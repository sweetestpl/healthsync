(function(){
  const loginForm = document.getElementById("loginForm");
  const demoBtn = document.getElementById("demoBtn");

  function makeId(){
    return "u_" + Math.random().toString(16).slice(2);
  }

  function login(email){
    const db = loadDB();
    // userId by email (simple)
    let userId = Object.keys(db.users).find(id => db.users[id].email === email);
    if(!userId){
      userId = makeId();
      ensureUser(db, userId, email);
    }
    db.currentUserId = userId;
    saveDB(db);
    window.location.href = "app.html";
  }

  if(loginForm){
    loginForm.addEventListener("submit", (e)=>{
      e.preventDefault();
      const email = document.getElementById("email").value.trim().toLowerCase();
      // password ignored for demo
      login(email);
    });
  }

  if(demoBtn){
    demoBtn.addEventListener("click", ()=>{
      login("demo@healthsync.app");
    });
  }

  // Logout on app
  const logoutBtn = document.getElementById("logoutBtn");
  if(logoutBtn){
    logoutBtn.addEventListener("click", ()=>{
      const db = loadDB();
      db.currentUserId = null;
      saveDB(db);
      window.location.href = "login.html";
    });
  }
})();
