const { ipcRenderer } = require('electron');

let isRecording = false;
let recordedActions = [];
let selectedAction = null;
let flowNodes = [];
let currentNodeId = 0;

// DOM要素の取得
const recordBtn = document.getElementById('recordBtn');
const stopBtn = document.getElementById('stopBtn');
const playBtn = document.getElementById('playBtn');
const saveBtn = document.getElementById('saveBtn');
const loadBtn = document.getElementById('loadBtn');
const actionList = document.getElementById('actionList');
const flowCanvas = document.getElementById('flowCanvas');
const ctx = flowCanvas.getContext('2d');
const properties = document.getElementById('properties');
const status = document.getElementById('status');

// キャンバスのサイズ設定
function resizeCanvas() {
    const container = flowCanvas.parentElement;
    flowCanvas.width = container.clientWidth;
    flowCanvas.height = container.clientHeight;
    drawFlow();
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// 録画開始
recordBtn.addEventListener('click', async () => {
    isRecording = true;
    recordedActions = [];
    recordBtn.disabled = true;
    stopBtn.disabled = false;
    recordBtn.classList.add('recording');
    status.textContent = '録画中...';
    
    // 画面キャプチャの開始
    startCapture();
});

// 録画停止
stopBtn.addEventListener('click', () => {
    isRecording = false;
    recordBtn.disabled = false;
    stopBtn.disabled = true;
    recordBtn.classList.remove('recording');
    status.textContent = '録画停止';
    
    // フローに変換
    convertToFlow();
});

// 再生
playBtn.addEventListener('click', async () => {
    status.textContent = '再生中...';
    playBtn.disabled = true;
    
    for (const action of recordedActions) {
        await executeAction(action);
        await sleep(action.delay || 1000);
    }
    
    playBtn.disabled = false;
    status.textContent = '再生完了';
});

// 保存
saveBtn.addEventListener('click', () => {
    const workflow = {
        name: prompt('ワークフロー名を入力してください:'),
        actions: recordedActions,
        nodes: flowNodes,
        created: new Date().toISOString()
    };
    
    if (workflow.name) {
        const json = JSON.stringify(workflow, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${workflow.name}.json`;
        a.click();
        status.textContent = `${workflow.name}を保存しました`;
    }
});

// 読み込み
loadBtn.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (event) => {
            const workflow = JSON.parse(event.target.result);
            recordedActions = workflow.actions || [];
            flowNodes = workflow.nodes || [];
            updateActionList();
            drawFlow();
            status.textContent = `${workflow.name}を読み込みました`;
        };
        reader.readAsText(file);
    };
    input.click();
});

// 画面キャプチャ開始
async function startCapture() {
    // マウスとキーボードのイベントをリッスン
    document.addEventListener('click', recordClick);
    document.addEventListener('keydown', recordKeypress);
    
    // 定期的にマウス位置を取得
    captureInterval = setInterval(async () => {
        if (isRecording) {
            const mousePos = await ipcRenderer.invoke('get-mouse-position');
            // マウス位置を記録（必要に応じて）
        }
    }, 100);
}

// クリックの記録
function recordClick(event) {
    if (!isRecording) return;
    
    const action = {
        type: 'click',
        x: event.clientX,
        y: event.clientY,
        timestamp: Date.now(),
        element: event.target.tagName,
        text: event.target.textContent?.substring(0, 50)
    };
    
    recordedActions.push(action);
    addActionToList(action);
}

// キー入力の記録
function recordKeypress(event) {
    if (!isRecording) return;
    
    const action = {
        type: 'keypress',
        key: event.key,
        code: event.code,
        timestamp: Date.now()
    };
    
    recordedActions.push(action);
    addActionToList(action);
}

// アクションリストに追加
function addActionToList(action) {
    const item = document.createElement('div');
    item.className = 'action-item';
    item.innerHTML = `
        <strong>${action.type}</strong>
        <div style="font-size: 0.9em; color: #666;">
            ${action.type === 'click' ? `位置: (${action.x}, ${action.y})` : `キー: ${action.key}`}
        </div>
    `;
    
    item.addEventListener('click', () => {
        document.querySelectorAll('.action-item').forEach(el => el.classList.remove('selected'));
        item.classList.add('selected');
        selectedAction = action;
        showProperties(action);
    });
    
    actionList.appendChild(item);
}

// アクションリストを更新
function updateActionList() {
    actionList.innerHTML = '';
    recordedActions.forEach(action => addActionToList(action));
}

// プロパティを表示
function showProperties(action) {
    let html = '<div class="property-group">';
    html += `<label>タイプ</label>`;
    html += `<input type="text" value="${action.type}" readonly>`;
    html += '</div>';
    
    if (action.type === 'click') {
        html += '<div class="property-group">';
        html += `<label>X座標</label>`;
        html += `<input type="number" value="${action.x}" onchange="updateActionProperty('x', this.value)">`;
        html += '</div>';
        
        html += '<div class="property-group">';
        html += `<label>Y座標</label>`;
        html += `<input type="number" value="${action.y}" onchange="updateActionProperty('y', this.value)">`;
        html += '</div>';
    } else if (action.type === 'keypress') {
        html += '<div class="property-group">';
        html += `<label>キー</label>`;
        html += `<input type="text" value="${action.key}" onchange="updateActionProperty('key', this.value)">`;
        html += '</div>';
    }
    
    html += '<div class="property-group">';
    html += `<label>遅延 (ms)</label>`;
    html += `<input type="number" value="${action.delay || 1000}" onchange="updateActionProperty('delay', this.value)">`;
    html += '</div>';
    
    properties.innerHTML = html;
}

// アクションのプロパティを更新
window.updateActionProperty = function(prop, value) {
    if (selectedAction) {
        selectedAction[prop] = prop === 'x' || prop === 'y' || prop === 'delay' ? parseInt(value) : value;
    }
};

// フローに変換
function convertToFlow() {
    flowNodes = [];
    
    // スタートノード
    flowNodes.push({
        id: currentNodeId++,
        type: 'start',
        label: 'スタート',
        x: 50,
        y: 50
    });
    
    // アクションをノードに変換
    recordedActions.forEach((action, index) => {
        flowNodes.push({
            id: currentNodeId++,
            type: 'action',
            label: action.type === 'click' ? 'クリック' : 'キー入力',
            action: action,
            x: 50 + (index + 1) * 180,
            y: 50
        });
    });
    
    drawFlow();
}

// フローを描画
function drawFlow() {
    ctx.clearRect(0, 0, flowCanvas.width, flowCanvas.height);
    
    // 接続線を描画
    for (let i = 0; i < flowNodes.length - 1; i++) {
        const from = flowNodes[i];
        const to = flowNodes[i + 1];
        
        ctx.beginPath();
        ctx.moveTo(from.x + 75, from.y + 25);
        ctx.lineTo(to.x + 75, to.y + 25);
        ctx.strokeStyle = '#667eea';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // 矢印
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        ctx.beginPath();
        ctx.moveTo(to.x + 75, to.y + 25);
        ctx.lineTo(to.x + 75 - 10 * Math.cos(angle - Math.PI/6), to.y + 25 - 10 * Math.sin(angle - Math.PI/6));
        ctx.lineTo(to.x + 75 - 10 * Math.cos(angle + Math.PI/6), to.y + 25 - 10 * Math.sin(angle + Math.PI/6));
        ctx.closePath();
        ctx.fillStyle = '#667eea';
        ctx.fill();
    }
    
    // ノードを描画
    flowNodes.forEach(node => {
        // ノードの背景
        if (node.type === 'start') {
            ctx.fillStyle = '#1dd1a1';
        } else if (node.type === 'action') {
            ctx.fillStyle = '#54a0ff';
        } else if (node.type === 'condition') {
            ctx.fillStyle = '#feca57';
        }
        
        ctx.fillRect(node.x, node.y, 150, 50);
        
        // ノードの枠線
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(node.x, node.y, 150, 50);
        
        // テキスト
        ctx.fillStyle = '#fff';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.label, node.x + 75, node.y + 25);
    });
}

// アクション実行
async function executeAction(action) {
    const result = await ipcRenderer.invoke('execute-action', action);
    return result;
}

// スリープ関数
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ドラッグ&ドロップ機能
let isDragging = false;
let draggedNode = null;
let dragOffset = { x: 0, y: 0 };

flowCanvas.addEventListener('mousedown', (e) => {
    const rect = flowCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // クリックされたノードを探す
    for (const node of flowNodes) {
        if (x >= node.x && x <= node.x + 150 && y >= node.y && y <= node.y + 50) {
            isDragging = true;
            draggedNode = node;
            dragOffset.x = x - node.x;
            dragOffset.y = y - node.y;
            break;
        }
    }
});

flowCanvas.addEventListener('mousemove', (e) => {
    if (isDragging && draggedNode) {
        const rect = flowCanvas.getBoundingClientRect();
        draggedNode.x = e.clientX - rect.left - dragOffset.x;
        draggedNode.y = e.clientY - rect.top - dragOffset.y;
        drawFlow();
    }
});

flowCanvas.addEventListener('mouseup', () => {
    isDragging = false;
    draggedNode = null;
});

// 初期化
status.textContent = '準備完了';