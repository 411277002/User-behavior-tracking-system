const StorageModule = (() => {
    const STORAGE_KEY = 'userBehaviorEvents';
    return {
        save: (events) => {
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(events)); return true; } 
            catch (e) { console.error('Storage Error', e); return false; }
        },
        load: () => {
            try { const data = localStorage.getItem(STORAGE_KEY); return data ? JSON.parse(data) : []; } 
            catch (e) { return []; }
        },
        clear: () => localStorage.removeItem(STORAGE_KEY)
    };
})();

const UIModule = (() => {
    let chart = null; 
    let currentFilter = 'all';
    let currentSort = 'desc';

    const updateStats = () => {
        const events = EventTracker.getEvents();
        const setText = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };
        
        setText('totalEvents', events.length);
        setText('clickCount', events.filter(e => e.type === 'click').length);
        setText('inputCount', events.filter(e => e.type === 'input').length);
        setText('scrollCount', events.filter(e => e.type === 'scroll').length);
    };

    const updateTable = () => {
        const events = EventTracker.getEvents();
        let filtered = currentFilter === 'all' ? events : events.filter(e => e.type === currentFilter);
        filtered.sort((a, b) => currentSort === 'desc' ? b.id - a.id : a.id - b.id);
        
        const tbody = document.getElementById('eventTableBody');
        if (!tbody) return;

        if (filtered.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-state">沒有符合的事件</td></tr>';
            return;
        }
        
        tbody.innerHTML = filtered.map(e => {
            let details = '';
            if (e.type === 'scroll') details = `位置: ${parseInt(e.scrollTop)}px`;
            else if (e.type === 'input') details = `輸入長度: ${e.inputLength}`;
            else if (e.target.text) details = `文字: ${e.target.text}`;
            
            const targetStr = e.target.id ? `#${e.target.id}` : `<${e.target.tagName}>`;
            
            return `<tr><td>${e.id}</td><td><span class="event-type event-${e.type}">${e.type}</span></td><td>${targetStr}</td><td>${e.time}</td><td>${details}</td></tr>`;
        }).join('');
    };

    const updateChart = () => {
        if (typeof Chart === 'undefined') {
            console.warn('Chart.js 未載入,無法顯示圖表');
            return;
        }

        const canvas = document.getElementById('eventChart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        const events = EventTracker.getEvents();
        const counts = [
            events.filter(e => e.type === 'click').length,
            events.filter(e => e.type === 'input').length,
            events.filter(e => e.type === 'scroll').length
        ];

        if (chart) {
            chart.data.datasets[0].data = counts;
            chart.update();
        } else {
            canvas.parentElement.style.height = '300px';
            canvas.parentElement.style.position = 'relative';
            
            chart = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: ['點擊 (Click)', '輸入 (Input)', '滾動 (Scroll)'],
                    datasets: [{
                        label: '事件統計',
                        data: counts,
                        backgroundColor: ['#2196f3', '#9c27b0', '#ff9800'],
                        borderColor: '#ffffff',
                        borderWidth: 2,
                        hoverOffset: 10
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 1.5,
                    plugins: {
                        legend: { 
                            position: 'bottom', 
                            labels: { 
                                padding: 15, 
                                font: { size: 12 },
                                boxWidth: 15,
                                boxHeight: 15
                            } 
                        },
                        title: { 
                            display: true, 
                            text: '使用者互動行為分佈', 
                            padding: { top: 10, bottom: 15 }, 
                            font: { size: 14, weight: 'bold' } 
                        }
                    }
                }
            });
        }
    };

    return {
        refreshAll: () => { updateStats(); updateTable(); updateChart(); },
        setFilter: (f) => { currentFilter = f; updateTable(); },
        setSort: (s) => { currentSort = s; updateTable(); }
    };
})();

const EventTracker = (() => {
    let events = [];
    let isTracking = true;
    let eventIdCounter = 1;

    const getElementInfo = (element) => ({
        id: element.id || null,
        tagName: element.tagName.toLowerCase(),
        className: element.className || null,
        text: element.textContent ? element.textContent.slice(0, 30).trim() : null
    });

    const addEvent = (type, target, data = {}) => {
        if (!isTracking) return;
        
        const event = {
            id: eventIdCounter++,
            type: type,
            timestamp: new Date().toISOString(),
            time: new Date().toLocaleString('zh-TW'),
            target: getElementInfo(target),
            ...data
        };
        events.push(event);
        StorageModule.save(events);
        
        if (typeof UIModule !== 'undefined') {
            UIModule.refreshAll();
        }
    };

    const init = () => {
        events = StorageModule.load();
        eventIdCounter = events.length > 0 ? Math.max(...events.map(e => e.id)) + 1 : 1;
        
        document.addEventListener('click', e => addEvent('click', e.target), true);
        document.addEventListener('input', e => addEvent('input', e.target, { inputLength: e.target.value.length }), true);
        
        let scrollTimeout;
        document.addEventListener('scroll', e => {
            if (!scrollTimeout) {
                scrollTimeout = setTimeout(() => {
                    const target = e.target === document ? document.documentElement : e.target;
                    addEvent('scroll', target, { scrollTop: target.scrollTop });
                    scrollTimeout = null;
                }, 500);
            }
        }, true);
    };

    return {
        init,
        start: () => isTracking = true,
        pause: () => isTracking = false,
        getEvents: () => events,
        clearEvents: () => { events = []; eventIdCounter = 1; StorageModule.clear(); }
    };
})();

const PlaybackModule = (() => {
    let isPlaying = false;
    let timer = null;
    let idx = 0;

    const highlightElement = (event) => {
        let el = event.target.id ? document.getElementById(event.target.id) : null;
        
        if (event.type === 'scroll' && event.target.id) {
            const scrollContainer = document.getElementById(event.target.id);
            if(scrollContainer) scrollContainer.scrollTop = event.scrollTop;
        }
        
        if (el) {
            el.classList.add('highlight');
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => el.classList.remove('highlight'), 800);
        }
        
        const infoEl = document.getElementById('playbackInfo');
        if(infoEl) {
            infoEl.textContent = `[${event.type}] 目標: ${event.target.id || event.target.tagName} | 時間: ${event.time}`;
        }
    };

    const stop = () => { isPlaying = false; clearInterval(timer); };
    
    return {
        play: () => {
            if (isPlaying) return;
            const events = EventTracker.getEvents();
            if (!events.length) return alert('無資料');
            isPlaying = true;
            
            timer = setInterval(() => {
                if (idx >= events.length) { stop(); idx = 0; return; }
                highlightElement(events[idx]);
                idx++;
                const progEl = document.getElementById('playbackProgress');
                const timeEl = document.getElementById('playbackTime');
                if(progEl) progEl.style.width = `${(idx / events.length) * 100}%`;
                if(timeEl) timeEl.textContent = `${idx} / ${events.length}`;
            }, 1000);
        },
        pause: stop,
        reset: () => { 
            stop(); 
            idx = 0; 
            const progEl = document.getElementById('playbackProgress');
            const timeEl = document.getElementById('playbackTime');
            const infoEl = document.getElementById('playbackInfo');
            if(progEl) progEl.style.width = '0%';
            if(timeEl) timeEl.textContent = '0 / 0';
            if(infoEl) infoEl.textContent = '準備就緒';
        }
    };
})();

document.addEventListener('DOMContentLoaded', () => {
    EventTracker.init();
    UIModule.refreshAll();

    const bind = (id, fn) => {
        const btn = document.getElementById(id);
        if (btn) btn.onclick = fn;
    };

    bind('startTracking', () => { EventTracker.start(); alert('已開始'); });
    bind('pauseTracking', () => { EventTracker.pause(); alert('已暫停'); });
    
    bind('exportData', () => {
        const events = EventTracker.getEvents();
        if (!events.length) return alert('無資料');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(events, null, 2)], {type: 'application/json'}));
        a.download = 'tracking_data.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    });
    
    bind('clearData', () => { 
        if(confirm('確定清除?')) {
            EventTracker.clearEvents();
            UIModule.refreshAll();
        }
    });
    
    const filterSelect = document.getElementById('eventTypeFilter');
    if(filterSelect) filterSelect.onchange = (e) => UIModule.setFilter(e.target.value);
    
    const sortSelect = document.getElementById('sortOrder');
    if(sortSelect) sortSelect.onchange = (e) => UIModule.setSort(e.target.value);
    
    bind('playPath', PlaybackModule.play);
    bind('pausePath', PlaybackModule.pause);
    bind('resetPath', PlaybackModule.reset);
});