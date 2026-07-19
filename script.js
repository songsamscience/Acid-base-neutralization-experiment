// === 상태 변수 ===
const INITIAL_ACID_VOL = 50; // 초기 HCl 부피 (이론상 단위)
const NEUTRAL_POINT = 50;    // 중화점 (NaOH 50 추가 시)
let baseVolume = 0;          // 현재 추가된 NaOH 부피

// 이온 개수 (단위: 10 당 1개로 시각화 매핑)
let h_count = INITIAL_ACID_VOL; 
let cl_count = INITIAL_ACID_VOL;
let na_count = 0;
let oh_count = 0;

let temperature = 25.0; // 초기 온도

// 데이터 기록 (그래프용)
const dataHistory = {
    labels: [0],
    h: [INITIAL_ACID_VOL],
    cl: [INITIAL_ACID_VOL],
    na: [0],
    oh: [0],
    temp: [25.0]
};

// === DOM 요소 ===
const dropEl = document.getElementById('drop');
const beakerLiquid = document.getElementById('beakerLiquid');
const tempBar = document.getElementById('tempBar');
const tempValue = document.getElementById('tempValue');
const baseVolumeText = document.getElementById('baseVolumeText');
const indicatorText = document.getElementById('indicatorText');
const microView = document.getElementById('microView');

const addDropBtn = document.getElementById('addDropBtn');
const autoAddBtn = document.getElementById('autoAddBtn');
const resetBtn = document.getElementById('resetBtn');

// === 차트 초기화 ===
const ionCtx = document.getElementById('ionChart').getContext('2d');
const tempCtx = document.getElementById('tempChart').getContext('2d');
Chart.defaults.color = '#cbd5e1';
Chart.defaults.font.family = 'Pretendard';
Chart.defaults.borderColor = 'rgba(255,255,255,0.1)';

const ionChart = new Chart(ionCtx, {
    type: 'line',
    data: {
        labels: dataHistory.labels,
        datasets: [
            { label: 'H⁺ 이온', data: dataHistory.h, borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.1)', fill: true, tension: 0.4 },
            { label: 'Cl⁻ 이온', data: dataHistory.cl, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.1)', fill: true, tension: 0.4 },
            { label: 'Na⁺ 이온', data: dataHistory.na, borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.1)', fill: true, tension: 0.4 },
            { label: 'OH⁻ 이온', data: dataHistory.oh, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', fill: true, tension: 0.4 }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'right' } },
        scales: {
            x: { title: { display: true, text: '추가된 NaOH 부피 (mL)' } },
            y: { title: { display: true, text: '이온 수 (상대값)' }, min: 0, max: 100 }
        }
    }
});

const tempChart = new Chart(tempCtx, {
    type: 'line',
    data: {
        labels: dataHistory.labels,
        datasets: [{
            label: '온도 (°C)',
            data: dataHistory.temp,
            borderColor: '#f43f5e',
            backgroundColor: 'rgba(244, 63, 94, 0.2)',
            fill: true,
            tension: 0.4
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top' } },
        scales: {
            x: { title: { display: true, text: '추가된 NaOH 부피 (mL)' } },
            y: { title: { display: true, text: '온도 (°C)' }, min: 20, max: 40 }
        }
    }
});

// === 미시적 관점(이온) 엔진 ===
// 시각화를 위해 이온 수를 1/10 로 스케일링
const SCALE = 10;
let ions = []; // 화면에 떠다니는 이온 객체 배열

class IonParticle {
    constructor(type) {
        this.type = type;
        this.el = document.createElement('div');
        this.el.className = `ion ${type}-ion`;
        
        let label = '';
        if (type === 'h') label = 'H⁺';
        else if (type === 'cl') label = 'Cl⁻';
        else if (type === 'na') label = 'Na⁺';
        else if (type === 'oh') label = 'OH⁻';
        else if (type === 'h2o') { label = 'H₂O'; this.el.className = `ion h2o-molecule`; }
        
        this.el.innerText = label;
        
        // Random start position inside microView
        this.x = Math.random() * (microView.clientWidth - 30);
        this.y = Math.random() * (microView.clientHeight - 30);
        
        // Random velocity
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        
        microView.appendChild(this.el);
        this.updatePos();
    }
    
    updatePos() {
        this.el.style.transform = `translate(${this.x}px, ${this.y}px)`;
    }
    
    move() {
        // Add Brownian jitter
        this.vx += (Math.random() - 0.5) * 0.5;
        this.vy += (Math.random() - 0.5) * 0.5;
        
        // Limit speed
        const speedLimit = 1.5;
        this.vx = Math.max(-speedLimit, Math.min(speedLimit, this.vx));
        this.vy = Math.max(-speedLimit, Math.min(speedLimit, this.vy));

        this.x += this.vx;
        this.y += this.vy;
        
        // Bounce off walls
        if (this.x <= 0 || this.x >= microView.clientWidth - 30) this.vx *= -1;
        if (this.y <= 0 || this.y >= microView.clientHeight - 30) this.vy *= -1;
        
        this.x = Math.max(0, Math.min(this.x, microView.clientWidth - 30));
        this.y = Math.max(0, Math.min(this.y, microView.clientHeight - 30));
        
        this.updatePos();
    }
}

function initMicroView() {
    microView.innerHTML = '';
    ions = [];
    // 5 H+, 5 Cl-
    for (let i = 0; i < h_count / SCALE; i++) ions.push(new IonParticle('h'));
    for (let i = 0; i < cl_count / SCALE; i++) ions.push(new IonParticle('cl'));
}

function animateMicroView() {
    ions.forEach(ion => ion.move());
    requestAnimationFrame(animateMicroView);
}
initMicroView();
animateMicroView();

// 중화 반응 시뮬레이션 (애니메이션 상에서 H와 OH를 찾아서 H2O로 변환)
function triggerNeutralization() {
    const h_ion = ions.find(i => i.type === 'h');
    const oh_ion = ions.find(i => i.type === 'oh');
    
    if (h_ion && oh_ion) {
        // H와 OH 제거
        ions = ions.filter(i => i !== h_ion && i !== oh_ion);
        h_ion.el.remove();
        oh_ion.el.remove();
        // H2O 추가
        let water = new IonParticle('h2o');
        // 물 분자가 중화된 위치에서 생성되도록 설정
        water.x = (h_ion.x + oh_ion.x) / 2;
        water.y = (h_ion.y + oh_ion.y) / 2;
        water.el.classList.add('flash-effect');
        setTimeout(() => water.el.classList.remove('flash-effect'), 500);
        ions.push(water);
    }
}

// === 거시적 로직 (시뮬레이션) ===
function addBaseDrop() {
    if (baseVolume >= 100) return; // 최대치
    
    // 1. 방울 떨어지는 애니메이션
    dropEl.style.animation = 'none';
    void dropEl.offsetWidth; // trigger reflow
    dropEl.style.animation = 'dropFall 0.5s ease-in forwards';
    
    // 2. 상태 업데이트 (1방울 = 10mL 가정)
    setTimeout(() => {
        baseVolume += 10;
        
        // 계산
        na_count += 10;
        if (h_count > 0) {
            h_count -= 10; // H+ 와 OH- 반응
            
            // 미시적 애니메이션에 반영
            ions.push(new IonParticle('na'));
            let tempOH = new IonParticle('oh');
            ions.push(tempOH);
            
            // 0.5초 뒤에 물로 결합하는 애니메이션 연출
            setTimeout(() => {
                triggerNeutralization();
            }, 500);

        } else {
            oh_count += 10;
            // 미시적 애니메이션 반영 (그냥 남음)
            ions.push(new IonParticle('na'));
            ions.push(new IonParticle('oh'));
        }
        
        // 온도 계산 (간단한 모델: 중화열로 상승 후, 부피 증가로 하락)
        if (baseVolume <= NEUTRAL_POINT) {
            temperature = 25.0 + (baseVolume / 10) * 2; // 최대 35도
        } else {
            // 중화 반응 끝, 용액 추가로 인한 냉각 효과
            let excess = baseVolume - NEUTRAL_POINT;
            temperature = 35.0 - (excess / 10) * 0.5;
        }
        
        updateUI();
        updateCharts();
        
    }, 450); // 방울 떨어지는 시간 동기화
}

function updateUI() {
    // 텍스트 업데이트
    baseVolumeText.innerText = baseVolume;
    tempValue.innerText = temperature.toFixed(1) + '°C';
    
    // 온도계 바 업데이트
    let tempPercent = ((temperature - 20) / 20) * 100; // 20~40도 기준
    tempBar.style.height = `${tempPercent}%`;
    const thermometer = document.querySelector('.thermometer');
    if (temperature > 28) thermometer.classList.add('hot');
    else thermometer.classList.remove('hot');
    
    // 비커 용액 높이 증가
    let baseHeight = 40;
    let newHeight = baseHeight + (baseVolume / 100) * 60;
    beakerLiquid.style.height = `${newHeight}px`;
    
    // 지시약 색상 업데이트 (BTB)
    if (baseVolume < NEUTRAL_POINT) {
        beakerLiquid.style.backgroundColor = 'var(--color-acid)';
        indicatorText.innerText = '노란색 (산성)';
        indicatorText.style.color = '#f1c40f';
    } else if (baseVolume === NEUTRAL_POINT) {
        beakerLiquid.style.backgroundColor = 'var(--color-neutral)';
        indicatorText.innerText = '초록색 (중성 - 중화점)';
        indicatorText.style.color = '#2ecc71';
    } else {
        beakerLiquid.style.backgroundColor = 'var(--color-base)';
        indicatorText.innerText = '파란색 (염기성)';
        indicatorText.style.color = '#3498db';
    }
}

function updateCharts() {
    dataHistory.labels.push(baseVolume);
    dataHistory.h.push(h_count);
    dataHistory.cl.push(cl_count);
    dataHistory.na.push(na_count);
    dataHistory.oh.push(oh_count);
    dataHistory.temp.push(temperature);
    
    ionChart.update();
    tempChart.update();
}

// === 이벤트 리스너 ===
addDropBtn.addEventListener('click', () => {
    addDropBtn.disabled = true;
    addBaseDrop();
    setTimeout(() => { addDropBtn.disabled = false; }, 600);
});

let autoInterval = null;
autoAddBtn.addEventListener('click', () => {
    if (autoInterval) {
        clearInterval(autoInterval);
        autoInterval = null;
        autoAddBtn.innerText = '연속 넣기';
        autoAddBtn.classList.replace('danger', 'secondary');
    } else {
        autoAddBtn.innerText = '정지';
        autoAddBtn.classList.replace('secondary', 'danger');
        autoInterval = setInterval(() => {
            if (baseVolume >= 100) {
                clearInterval(autoInterval);
                autoInterval = null;
                autoAddBtn.innerText = '연속 넣기';
                autoAddBtn.classList.replace('danger', 'secondary');
                return;
            }
            addBaseDrop();
        }, 1200);
    }
});

resetBtn.addEventListener('click', () => {
    if (autoInterval) { clearInterval(autoInterval); autoInterval = null; }
    
    baseVolume = 0;
    h_count = INITIAL_ACID_VOL;
    cl_count = INITIAL_ACID_VOL;
    na_count = 0;
    oh_count = 0;
    temperature = 25.0;
    
    dataHistory.labels = [0];
    dataHistory.h = [INITIAL_ACID_VOL];
    dataHistory.cl = [INITIAL_ACID_VOL];
    dataHistory.na = [0];
    dataHistory.oh = [0];
    dataHistory.temp = [25.0];
    
    ionChart.data.labels = dataHistory.labels;
    ionChart.data.datasets[0].data = dataHistory.h;
    ionChart.data.datasets[1].data = dataHistory.cl;
    ionChart.data.datasets[2].data = dataHistory.na;
    ionChart.data.datasets[3].data = dataHistory.oh;
    ionChart.update();
    
    tempChart.data.labels = dataHistory.labels;
    tempChart.data.datasets[0].data = dataHistory.temp;
    tempChart.update();
    
    autoAddBtn.innerText = '연속 넣기';
    autoAddBtn.classList.remove('danger');
    autoAddBtn.classList.add('secondary');
    
    initMicroView();
    updateUI();
});
