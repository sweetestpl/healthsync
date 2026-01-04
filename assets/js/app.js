(function(){
  // ===== Guard login =====
  const db0 = loadDB();
  if(!db0.currentUserId){
    window.location.href = "login.html";
    return;
  }

  // ===== DOM refs =====
  const helloUser = document.getElementById("helloUser");
  const goalPill = document.getElementById("goalPill");

  const inKcalEl = document.getElementById("inKcal");
  const outKcalEl = document.getElementById("outKcal");
  const remainKcalEl = document.getElementById("remainKcal");
  const targetKcalText = document.getElementById("targetKcalText");

  const stepsVal = document.getElementById("stepsVal");
  const stepsInput = document.getElementById("stepsInput");
  const saveStepsBtn = document.getElementById("saveStepsBtn");

  const complianceBar = document.getElementById("complianceBar");
  const complianceText = document.getElementById("complianceText");

  const previewBox = document.getElementById("previewBox");
  const foodFile = document.getElementById("foodFile");
  const processBtn = document.getElementById("processBtn");
  const manualBtn = document.getElementById("manualBtn");
  const addToLogBtn = document.getElementById("addToLogBtn");

  const estKcal = document.getElementById("estKcal");
  const estProtein = document.getElementById("estProtein");
  const estCarbs = document.getElementById("estCarbs");
  const estFat = document.getElementById("estFat");

  const coachBox = document.getElementById("coachBox");
  const mealList = document.getElementById("mealList");
  const workoutList = document.getElementById("workoutList");

  // onboarding
  const onboardingModal = document.getElementById("onboardingModal");
  const openOnboardingBtn = document.getElementById("openOnboardingBtn");
  const closeOnboardingBtn = document.getElementById("closeOnboardingBtn");
  const onboardingForm = document.getElementById("onboardingForm");

  const nameInput = document.getElementById("nameInput");
  const ageInput = document.getElementById("ageInput");
  const genderInput = document.getElementById("genderInput");
  const activityInput = document.getElementById("activityInput");
  const heightInput = document.getElementById("heightInput");
  const weightInput = document.getElementById("weightInput");
  const goalInput = document.getElementById("goalInput");

  // ===== State =====
  let currentEstimate = null;
  let chart = null;

  // ===== Helpers (TDEE) =====
  function calcBMR({gender, weight, height, age}){
    const s = (gender === "male") ? 5 : -161;
    return (10*weight) + (6.25*height) - (5*age) + s;
  }
  function activityMultiplier(level){
    return { sedentary:1.2, light:1.375, moderate:1.55, active:1.725 }[level] || 1.2;
  }
  function calcTargetCalories(tdee, goal){
    if(goal === "cut") return Math.round(tdee - 300);
    if(goal === "bulk") return Math.round(tdee + 250);
    return Math.round(tdee);
  }
  function goalLabel(goal){
    if(goal === "cut") return "Turun Berat";
    if(goal === "bulk") return "Bulking";
    return "Body Recomp";
  }

  function uid(){
    return loadDB().currentUserId;
  }

  function getUser(){
    const db = loadDB();
    return db.users[db.currentUserId];
  }

  function showModal(show){
    onboardingModal.setAttribute("aria-hidden", show ? "false" : "true");
  }

  // ===== Core calc =====
  function calcTotals(log){
    const inKcal = log.meals.reduce((s,m)=>s+(m.kcal||0),0);
    const protein = log.meals.reduce((s,m)=>s+(m.protein||0),0);
    const carbs = log.meals.reduce((s,m)=>s+(m.carbs||0),0);
    const fat = log.meals.reduce((s,m)=>s+(m.fat||0),0);
    return { inKcal, protein, carbs, fat, outKcal: log.burnedKcal };
  }

  function generateCoaching(profile, totals){
    const remaining = profile.calorieTarget - totals.inKcal + totals.outKcal;
    const proteinTarget = Math.round(profile.weight * 1.6);
    const proteinNeed = Math.max(0, proteinTarget - totals.protein);

    let status = "On track";
    let badge = "maintenance";
    if(remaining > 200){ status = "Masih ada sisa kalori — aman tambah makanan"; badge = "defisit"; }
    if(remaining < -150){ status = "Kelebihan kalori — pertimbangkan aktivitas ringan"; badge = "surplus"; }

    // Menu recommendation (simple rules)
    let foodRec = "Pilihan aman: ayam/ikan + nasi secukupnya + sayur.";
    if(remaining < 150) foodRec = "Pilih snack ringan: buah / yogurt / telur rebus.";
    if(proteinNeed > 20) foodRec = `Fokus protein: kurang ~${proteinNeed}g. Coba: dada ayam / telur / tempe.`;

    return { remaining, status, badge, proteinTarget, proteinNeed, foodRec };
  }

  // ===== Workouts (auto choose) =====
  function recommendedWorkouts(profile, totals){
    const remaining = profile.calorieTarget - totals.inKcal + totals.outKcal;

    // rules:
    // - cut: more cardio/HIIT
    // - recomp: balanced strength + steps
    // - bulk: strength focus
    const base = [
      { id:"walk30", title:"Jalan cepat", detail:"30 menit", kcal:110, tag:"Low impact" },
      { id:"hiit20", title:"HIIT", detail:"20 menit", kcal:168, tag:"Fat burn" },
      { id:"squat10", title:"Squat", detail:"3×15 (10 menit)", kcal:63, tag:"Strength" },
      { id:"core10", title:"Core", detail:"Plank + crunch (10 menit)", kcal:60, tag:"Core" },
    ];

    let pick = [];
    if(profile.goal === "cut"){
      pick = remaining < -150 ? [base[0], base[3]] : [base[1], base[0]];
    } else if(profile.goal === "bulk"){
      pick = [base[2], base[3]];
    } else {
      pick = [base[2], base[0]];
    }
    return pick;
  }

  // ===== CRUD meals =====
  function addMeal(meal){
    const db = loadDB();
    const key = getTodayKey();
    const log = ensureTodayLog(db);
    meal.id = crypto.randomUUID();
    meal.time ||= new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    log.meals.push(meal);
    db.users[db.currentUserId].logs[key] = log;
    saveDB(db);
    refreshUI();
  }

  function deleteMeal(mealId){
    const db = loadDB();
    const key = getTodayKey();
    const log = ensureTodayLog(db);
    log.meals = log.meals.filter(m => m.id !== mealId);
    db.users[db.currentUserId].logs[key] = log;
    saveDB(db);
    refreshUI();
  }

  function editMeal(mealId){
    const user = getUser();
    const key = getTodayKey();
    const log = user.logs[key] || { meals:[] };
    const meal = log.meals.find(m => m.id === mealId);
    if(!meal) return;

    const name = prompt("Nama makanan:", meal.name || "");
    if(name === null) return;
    const kcal = Number(prompt("Kalori (kcal):", meal.kcal ?? 0));
    const protein = Number(prompt("Protein (g):", meal.protein ?? 0));
    const carbs = Number(prompt("Karbo (g):", meal.carbs ?? 0));
    const fat = Number(prompt("Lemak (g):", meal.fat ?? 0));

    const db = loadDB();
    const log2 = ensureTodayLog(db);
    const idx = log2.meals.findIndex(m => m.id === mealId);
    if(idx >= 0){
      log2.meals[idx] = { ...log2.meals[idx], name, kcal, protein, carbs, fat };
      db.users[db.currentUserId].logs[key] = log2;
      saveDB(db);
      refreshUI();
    }
  }

  // ===== Workouts =====
  function completeWorkout(workoutId, kcalBurn){
    const db = loadDB();
    const key = getTodayKey();
    const log = ensureTodayLog(db);
    if(!log.workoutsDone.includes(workoutId)){
      log.workoutsDone.push(workoutId);
      log.burnedKcal += kcalBurn;
    }
    db.users[db.currentUserId].logs[key] = log;
    saveDB(db);
    refreshUI();
  }

  function updateSteps(steps){
    const db = loadDB();
    const key = getTodayKey();
    const log = ensureTodayLog(db);
    log.steps = steps;
    db.users[db.currentUserId].logs[key] = log;
    saveDB(db);
    refreshUI();
  }

  // ===== Scanner preview =====
  if(foodFile){
    foodFile.addEventListener("change", ()=>{
      const file = foodFile.files?.[0];
      if(!file) return;
      const url = URL.createObjectURL(file);
      previewBox.innerHTML = `<img src="${url}" alt="preview">`;
    });
  }

  function setEstimate(est){
    currentEstimate = est;
    estKcal.textContent = `${est.kcal} kcal`;
    estProtein.textContent = `${est.protein} g`;
    estCarbs.textContent = `${est.carbs} g`;
    estFat.textContent = `${est.fat} g`;
    addToLogBtn.disabled = false;
  }

  // Mock processing
  if(processBtn){
    processBtn.addEventListener("click", ()=>{
      // mock: random plausible estimate
      const preset = [
        { name:"Nasi + Ayam", kcal:520, protein:32, carbs:62, fat:14 },
        { name:"Mie + Telur", kcal:480, protein:18, carbs:65, fat:16 },
        { name:"Salad + Tuna", kcal:340, protein:28, carbs:22, fat:12 },
        { name:"Roti + Susu", kcal:360, protein:16, carbs:48, fat:10 }
      ];
      const pick = preset[Math.floor(Math.random()*preset.length)];
      setEstimate(pick);
    });
  }

  // Manual input
  if(manualBtn){
    manualBtn.addEventListener("click", ()=>{
      const name = prompt("Nama makanan:");
      if(!name) return;
      const kcal = Number(prompt("Kalori (kcal):", "300"));
      const protein = Number(prompt("Protein (g):", "15"));
      const carbs = Number(prompt("Karbo (g):", "40"));
      const fat = Number(prompt("Lemak (g):", "8"));
      setEstimate({ name, kcal, protein, carbs, fat });
    });
  }

  if(addToLogBtn){
    addToLogBtn.addEventListener("click", ()=>{
      if(!currentEstimate) return;
      addMeal({
        name: currentEstimate.name,
        kcal: currentEstimate.kcal,
        protein: currentEstimate.protein,
        carbs: currentEstimate.carbs,
        fat: currentEstimate.fat
      });
      // reset estimate
      currentEstimate = null;
      estKcal.textContent = "-";
      estProtein.textContent = "-";
      estCarbs.textContent = "-";
      estFat.textContent = "-";
      addToLogBtn.disabled = true;
    });
  }

  // Steps
  if(saveStepsBtn){
    saveStepsBtn.addEventListener("click", ()=>{
      const v = Number(stepsInput.value || 0);
      updateSteps(v);
    });
  }

  // Onboarding controls
  openOnboardingBtn?.addEventListener("click", ()=>{
    prefillOnboarding();
    showModal(true);
  });
  closeOnboardingBtn?.addEventListener("click", ()=> showModal(false));

  onboardingForm?.addEventListener("submit", (e)=>{
    e.preventDefault();
    const db = loadDB();
    const user = db.users[db.currentUserId];

    const profile = {
      name: nameInput.value.trim(),
      age: Number(ageInput.value),
      gender: genderInput.value,
      activityLevel: activityInput.value,
      height: Number(heightInput.value),
      weight: Number(weightInput.value),
      goal: goalInput.value,
    };

    const bmr = calcBMR(profile);
    const tdee = Math.round(bmr * activityMultiplier(profile.activityLevel));
    const calorieTarget = calcTargetCalories(tdee, profile.goal);

    user.profile = { ...profile, bmr, tdee, calorieTarget };
    saveDB(db);
    showModal(false);
    refreshUI();
  });

  function prefillOnboarding(){
    const user = getUser();
    const p = user.profile;
    if(!p) return;
    nameInput.value = p.name || "";
    ageInput.value = p.age || 20;
    genderInput.value = p.gender || "male";
    activityInput.value = p.activityLevel || "light";
    heightInput.value = p.height || 170;
    weightInput.value = p.weight || 65;
    goalInput.value = p.goal || "recomp";
  }

  // ===== Chart =====
  function buildChart(keys, inArr, outArr){
    const ctx = document.getElementById("weekChart");
    if(!ctx) return;

    const labels = keys.map(k => k.slice(5)); // MM-DD
    if(chart) chart.destroy();

    chart = new Chart(ctx, {
      type:"bar",
      data:{
        labels,
        datasets:[
          { label:"Kalori Masuk", data: inArr },
          { label:"Kalori Terbakar", data: outArr },
        ]
      },
      options:{
        responsive:true,
        plugins:{ legend:{ labels:{ color:"#A9B7D0" } } },
        scales:{
          x:{ ticks:{ color:"#A9B7D0" }, grid:{ color:"rgba(255,255,255,.06)" } },
          y:{ ticks:{ color:"#A9B7D0" }, grid:{ color:"rgba(255,255,255,.06)" } },
        }
      }
    });
  }

  // ===== UI render =====
  function refreshUI(){
    const db = loadDB();
    const user = db.users[db.currentUserId];

    // Hello
    helloUser.textContent = user.profile?.name ? `Halo, ${user.profile.name} 👋` : "Halo!";

    // Ensure profile
    if(!user.profile){
      showModal(true);
      return;
    }

    // Ensure today log
    const log = ensureTodayLog(db);
    saveDB(db);

    const totals = calcTotals(log);
    const coach = generateCoaching(user.profile, totals);
    const remaining = coach.remaining;

    // Header/goal
    goalPill.textContent = goalLabel(user.profile.goal);

    // Stats
    inKcalEl.textContent = totals.inKcal;
    outKcalEl.textContent = totals.outKcal;
    remainKcalEl.textContent = remaining;
    targetKcalText.textContent = `Target: ${user.profile.calorieTarget} kcal`;

    stepsVal.textContent = log.steps || 0;
    stepsInput.value = log.steps || 0;

    // compliance (0–100)
    const target = user.profile.calorieTarget;
    const used = totals.inKcal - totals.outKcal;
    const ratio = target > 0 ? Math.max(0, Math.min(1, used / target)) : 0;
    const pct = Math.round(ratio*100);
    complianceBar.style.width = `${pct}%`;
    complianceText.textContent = `${pct}% dari target (setelah aktivitas)`;

    // Coaching box
    coachBox.innerHTML = `
      <div class="row" style="justify-content:space-between">
        <div><span class="badge">Status</span> <b>${coach.status}</b></div>
        <div><span class="badge">Sisa</span> <b>${coach.remaining} kcal</b></div>
      </div>
      <div style="margin-top:8px">
        Target protein: <b>${coach.proteinTarget}g</b> • Kekurangan: <b>${coach.proteinNeed}g</b>
      </div>
      <div style="margin-top:8px">
        <span class="badge">Rekomendasi makan</span><br/>
        ${coach.foodRec}
      </div>
    `;

    // Meal list
    mealList.innerHTML = "";
    if(log.meals.length === 0){
      mealList.innerHTML = `<div class="muted">Belum ada makanan. Scan atau input manual dulu.</div>`;
    } else {
      log.meals.slice().reverse().forEach(m=>{
        const div = document.createElement("div");
        div.className = "item";
        div.innerHTML = `
          <div class="item-top">
            <div>
              <div class="item-title">${m.name || "Makanan"}</div>
              <div class="item-meta">${m.time || ""} • ${m.kcal||0} kcal • P ${m.protein||0}g • C ${m.carbs||0}g • F ${m.fat||0}g</div>
            </div>
            <div class="badge">${m.kcal||0} kcal</div>
          </div>
          <div class="item-actions">
            <button class="btn ghost" data-edit="${m.id}">Edit</button>
            <button class="btn danger" data-del="${m.id}">Hapus</button>
          </div>
        `;
        mealList.appendChild(div);
      });

      mealList.querySelectorAll("[data-del]").forEach(btn=>{
        btn.addEventListener("click", ()=> deleteMeal(btn.getAttribute("data-del")));
      });
      mealList.querySelectorAll("[data-edit]").forEach(btn=>{
        btn.addEventListener("click", ()=> editMeal(btn.getAttribute("data-edit")));
      });
    }

    // Workouts (recommended)
    const workouts = recommendedWorkouts(user.profile, totals);
    workoutList.innerHTML = "";
    workouts.forEach(w=>{
      const done = log.workoutsDone.includes(w.id);
      const div = document.createElement("div");
      div.className = "item";
      div.innerHTML = `
        <div class="item-top">
          <div>
            <div class="item-title">${w.title} <span class="badge">${w.tag}</span></div>
            <div class="item-meta">${w.detail} • ~${w.kcal} kcal</div>
          </div>
          <div class="badge">${done ? "Selesai ✅" : "Belum"}</div>
        </div>
        <div class="item-actions">
          <button class="btn ${done ? "ghost" : "success"}" ${done ? "disabled" : ""} data-do="${w.id}" data-kcal="${w.kcal}">
            ${done ? "Sudah dicatat" : "Tandai selesai"}
          </button>
        </div>
      `;
      workoutList.appendChild(div);
    });
    workoutList.querySelectorAll("[data-do]").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        const id = btn.getAttribute("data-do");
        const kcal = Number(btn.getAttribute("data-kcal"));
        completeWorkout(id, kcal);
      });
    });

    // Weekly chart
    const keys = last7DaysKeys();
    const inArr = [];
    const outArr = [];
    keys.forEach(k=>{
      const lg = user.logs[k];
      if(!lg){ inArr.push(0); outArr.push(0); return; }
      const t = calcTotals(lg);
      inArr.push(t.inKcal);
      outArr.push(t.outKcal);
    });
    buildChart(keys, inArr, outArr);
    const onTrackDays = keys.filter((k,idx)=>{
      const lg = user.logs[k];
      if(!lg) return false;
      const t = calcTotals(lg);
      const used = t.inKcal - t.outKcal;
      return Math.abs(used - user.profile.calorieTarget) <= 200;
    }).length;
    const weekInsight = document.getElementById("weekInsight");
    weekInsight.textContent = `On-track: ${onTrackDays}/7 hari (±200 kcal dari target).`;
  }

  // first run
  (function init(){
    // ensure log exists
    const db = loadDB();
    ensureTodayLog(db);
    saveDB(db);

    // show onboarding if missing
    const user = getUser();
    if(!user.profile){
      showModal(true);
    } else {
      showModal(false);
    }
    refreshUI();
  })();

})();
