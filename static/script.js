// ==========================================
// 1. بناء مجسم الخزان ثلاثي الأبعاد (Three.js)
// ==========================================
const container = document.getElementById("tank3dContainer");
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 1000);
camera.position.set(5.5, 4.2, 7.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1.5, 0);

// الإضاءة
const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

// قاعدة شبكية هندسية (Grid)
const gridHelper = new THREE.GridHelper(10, 20, 0x38bdf8, 0x1e293b);
scene.add(gridHelper);

// جسم الخزان الزجاجي الشفاف
const tankHeight = 3.6;
const tankRadius = 1.4;
const tankGeo = new THREE.CylinderGeometry(tankRadius, tankRadius, tankHeight, 36, 1, true);
const tankMat = new THREE.MeshPhysicalMaterial({
  color: 0x93c5fd,
  transparent: true,
  opacity: 0.22,
  roughness: 0.1,
  metalness: 0.1,
  side: THREE.DoubleSide
});
const tankMesh = new THREE.Mesh(tankGeo, tankMat);
tankMesh.position.y = tankHeight / 2;
scene.add(tankMesh);

// حلقات معدنية حول الخزان + غطاء علوي وسفلي
const ringGeo = new THREE.TorusGeometry(tankRadius + 0.02, 0.04, 16, 48);
const ringMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.2 });
[0.05, tankHeight / 2, tankHeight - 0.05].forEach(y => {
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  scene.add(ring);
});

// مجسم حساس Ultrasonic فوق الخزان
const sensorBox = new THREE.Mesh(
  new THREE.BoxGeometry(0.7, 0.25, 0.4),
  new THREE.MeshStandardMaterial({ color: 0x0284c7 })
);
sensorBox.position.set(0, tankHeight + 0.15, 0);
scene.add(sensorBox);

// المياه داخل الخزان
const waterGeo = new THREE.CylinderGeometry(tankRadius - 0.05, tankRadius - 0.05, 1, 36);
waterGeo.translate(0, 0.5, 0); // نقطة الارتكاز من الأسفل
const waterMat = new THREE.MeshPhysicalMaterial({
  color: 0x0ea5e9,
  transparent: true,
  opacity: 0.78,
  roughness: 0.15
});
const waterMesh = new THREE.Mesh(waterGeo, waterMat);
waterMesh.scale.y = 0.45 * (tankHeight - 0.1);
scene.add(waterMesh);

// مجسم المضخة وأنبوب الضخ الجانبي
const pumpMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.8, 0.65, 0.65),
  new THREE.MeshStandardMaterial({ color: 0x475569 })
);
pumpMesh.position.set(2.3, 0.35, 0);
scene.add(pumpMesh);

const pipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b });
const horizPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 16), pipeMat);
horizPipe.rotation.z = Math.PI / 2;
horizPipe.position.set(1.85, 0.35, 0);
scene.add(horizPipe);

let targetWaterRatio = 0.45;
let isPumpRunning = false;
let isLeakActive = false;

function animate3D() {
  requestAnimationFrame(animate3D);
  controls.update();

  // حركة ناعمة لارتفاع المياه
  const targetHeight = Math.max(0.03, targetWaterRatio * (tankHeight - 0.1));
  waterMesh.scale.y += (targetHeight - waterMesh.scale.y) * 0.08;

  // تموج بسيط عند تشغيل المضخة وتغيير لون المضخة والمياه
  if (isLeakActive) {
    waterMat.color.setHex(0xef4444);
  } else {
    waterMat.color.setHex(0x0ea5e9);
  }

  if (isPumpRunning) {
    pumpMesh.material.color.setHex(0x10b981);
    pipeMat.color.setHex(0x38bdf8);
    waterMesh.position.y = Math.sin(Date.now() * 0.01) * 0.02;
  } else {
    pumpMesh.material.color.setHex(0x475569);
    pipeMat.color.setHex(0x64748b);
    waterMesh.position.y = 0;
  }

  renderer.render(scene, camera);
}
animate3D();

window.addEventListener("resize", () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

// ==========================================
// 2. الرسم البياني (Chart.js)
// ==========================================
const ctx = document.getElementById("telemetryChart").getContext("2d");
const telemetryChart = new THREE.Chart ? null : new Chart(ctx, {
  type: "line",
  data: {
    labels: [],
    datasets: [
      {
        label: "مستوى المياه (%)",
        data: [],
        borderColor: "#38bdf8",
        backgroundColor: "rgba(56, 189, 248, 0.15)",
        fill: true,
        tension: 0.35
      },
      {
        label: "معدل التدفق (L/min)",
        data: [],
        borderColor: "#10b981",
        tension: 0.35
      }
    ]
  },
  options: {
    responsive: true,
    plugins: { legend: { labels: { color: "#f1f5f9" } } },
    scales: {
      x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } },
      y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" }, min: 0, max: 100 }
    }
  }
});

// ==========================================
// 3. تحديث البيانات وإرسال أوامر التحكم
// ==========================================
let simLeakState = false;

async function fetchStatus() {
  try {
    const res = await fetch("/api/status");
    const data = await res.json();
    const s = data.state;

    targetWaterRatio = s.water_level / 100;
    isPumpRunning = s.pump_state;
    isLeakActive = s.leak_detected;

    document.getElementById("waterLevelVal").innerText = `${s.water_level}%`;
    document.getElementById("levelBigText").innerText = `${s.water_level}%`;
    document.getElementById("waterProgress").style.width = `${s.water_level}%`;
    document.getElementById("flowRateVal").innerHTML = `${s.flow_rate} <small>L/min</small>`;
    document.getElementById("totalLitersVal").innerText = s.total_liters;
    document.getElementById("lastSeen").innerText = s.last_seen;
    document.getElementById("modeBadgeText").innerText = s.mode;

    // حالة الخزان
    const badge = document.getElementById("tankStateBadge");
    if (s.water_level <= s.min_level) {
      badge.innerText = "منخفض"; badge.className = "status-pill low";
    } else if (s.water_level >= s.max_level) {
      badge.innerText = "ممتلئ"; badge.className = "status-pill full";
    } else {
      badge.innerText = "طبيعي"; badge.className = "status-pill normal";
    }

    // حالة التسريب
    const leakBanner = document.getElementById("leakBanner");
    const leakText = document.getElementById("leakStatusVal");
    if (s.leak_detected) {
      leakBanner.classList.remove("hidden");
      leakText.innerText = "⚠️ يوجد تسريب!";
      leakText.className = "text-danger";
    } else {
      leakBanner.classList.add("hidden");
      leakText.innerText = "لا يوجد تسريب";
      leakText.className = "text-safe";
    }

    // حالة المضخة وأزرار التحكم
    document.getElementById("pumpStatusVal").innerText = s.pump_state ? "تعمل ON 🟢" : "متوقفة OFF 🔴";
    document.getElementById("btnAuto").classList.toggle("active", s.mode === "AUTO");
    document.getElementById("btnManual").classList.toggle("active", s.mode === "MANUAL");
    document.getElementById("btnPumpOn").disabled = s.mode !== "MANUAL";
    document.getElementById("btnPumpOff").disabled = s.mode !== "MANUAL";

    // تحديث الشارت
    telemetryChart.data.labels = data.history.labels;
    telemetryChart.data.datasets[0].data = data.history.levels;
    telemetryChart.data.datasets[1].data = data.history.flows;
    telemetryChart.update("none");

    // تحديث سجل الأحداث
    const logsList = document.getElementById("logsList");
    logsList.innerHTML = data.logs.map(item => `
      <li class="${item.level}">
        <span>${item.message}</span>
        <small>${item.time}</small>
      </li>
    `).join("");

  } catch (err) {
    console.error("Error fetching status:", err);
  }
}

async function setMode(mode) {
  await fetch("/api/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode })
  });
  fetchStatus();
}

async function setManualPump(state) {
  await fetch("/api/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ manual_pump: state })
  });
  fetchStatus();
}

async function saveThresholds() {
  const min_level = document.getElementById("minLevelInput").value;
  const max_level = document.getElementById("maxLevelInput").value;
  await fetch("/api/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ min_level, max_level })
  });
  fetchStatus();
}

// دوال المحاكاة للتجربة بدون هاردوير
async function simulateHardware() {
  const level = parseInt(document.getElementById("simLevelRange").value);
  document.getElementById("simLevelLabel").innerText = `${level}%`;
  await fetch("/api/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      water_level: level,
      flow_rate: level < 90 && !simLeakState ? 12.4 : 0.0,
      leak_detected: simLeakState
    })
  });
  fetchStatus();
}

function toggleSimLeak() {
  simLeakState = !simLeakState;
  const btn = document.getElementById("simLeakBtn");
  btn.classList.toggle("active", simLeakState);
  btn.innerText = simLeakState ? "إيقاف محاكاة التسريب ✅" : "محاكاة حدوث تسريب 💧";
  simulateHardware();
}

setInterval(fetchStatus, 2000);
fetchStatus();