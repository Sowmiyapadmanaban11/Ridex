// ============================================================
// app.js — RideX Full App Logic + Supabase Backend
// ============================================================

// ===== SUPABASE CONFIG =====
// Replace these with your actual Supabase project values
const SUPABASE_URL = "https://kgawcyogkydghjzogizz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_SI6hAqY7MKay9Vflc5wpRQ_O5usY_FG";

// Load Supabase via CDN (add this script tag BEFORE app.js in index.html):
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
const { createClient } = supabase;
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ===== STATE =====
let currentUser = null;
let currentProfile = null;
let currentRide = null;
let selectedRideType = "economy";
let selectedRating = 0;
let allRides = [];
let walletBalance = 500;

const FARE_RATES = { economy: 80, comfort: 120, premium: 200, xl: 150 };

// ============================================================
// AUTH
// ============================================================
function switchTab(tab) {
  document.querySelectorAll(".auth-tab").forEach(t => t.classList.remove("active"));
  document.getElementById("login-form").classList.add("hidden");
  document.getElementById("signup-form").classList.add("hidden");
  document.querySelector(`.auth-tab:${tab === "login" ? "first-child" : "last-child"}`).classList.add("active");
  document.getElementById(`${tab}-form`).classList.remove("hidden");
  document.getElementById("auth-msg").textContent = "";
}
async function handleSignup() {
  const name  = document.getElementById("signup-name").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const phone = document.getElementById("signup-phone").value.trim();
  const pass  = document.getElementById("signup-password").value;
  const role  = document.querySelector('input[name="role"]:checked').value;
  const msg   = document.getElementById("auth-msg");

  if (!name || !email || !pass) { msg.textContent = "⚠️ Please fill all fields."; return; }

  msg.textContent = "Creating account…";

  const { data, error } = await sb.from("users").insert({
    name, email, phone, password: pass, role, wallet_balance: 500
  }).select().single();

  if (error) { msg.textContent = "❌ " + error.message; return; }

  currentUser = data;
  currentProfile = data;
  walletBalance = 500;
  msg.textContent = "✅ Account created!";
  setTimeout(() => enterApp(), 1000);
}

async function handleLogin() {
  const email = document.getElementById("login-email").value.trim();
  const pass  = document.getElementById("login-password").value;
  const msg   = document.getElementById("auth-msg");

  if (!email || !pass) { msg.textContent = "⚠️ Enter email and password."; return; }
  msg.textContent = "Logging in…";

  const { data, error } = await sb.from("users")
    .select("*").eq("email", email).eq("password", pass).single();

  if (error || !data) { msg.textContent = "❌ Invalid email or password."; return; }

  currentUser = data;
  currentProfile = data;
  walletBalance = data.wallet_balance || 500;
  enterApp();
}

async function handleLogout() {
  await sb.auth.signOut();
  currentUser = null; currentProfile = null; currentRide = null;
  document.getElementById("app").classList.add("hidden");
  document.getElementById("auth-overlay").classList.add("active");
  switchTab("login");
}

async function loadProfile() {
  const { data } = await sb.from("profiles").select("*").eq("id", currentUser.id).single();
  if (data) {
    currentProfile = data;
    walletBalance = data.wallet_balance || 500;
  }
}

function enterApp() {
  document.getElementById("auth-overlay").classList.remove("active");
  document.getElementById("auth-overlay").classList.add("hidden");
  document.getElementById("app").classList.remove("hidden");
  document.getElementById("welcome-name").textContent = "Welcome, " + (currentProfile?.name || "Rider") + "!";
  document.getElementById("profile-name").value  = currentProfile?.name  || "";
  document.getElementById("profile-email").value = currentProfile?.email || "";
  document.getElementById("profile-phone").value = currentProfile?.phone || "";
  document.getElementById("wallet-balance").textContent = parseFloat(walletBalance).toFixed(2);
  loadDashboardStats();
  loadRideHistory();
}

// ============================================================
// NAVIGATION
// ============================================================
function showPage(page) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
  document.getElementById("page-" + page).classList.add("active");
  document.querySelector(`[data-page="${page}"]`)?.classList.add("active");
  const titles = { dashboard:"Dashboard", book:"Book Ride", tracking:"Track Ride", history:"Ride History", wallet:"Wallet", profile:"Profile" };
  document.getElementById("page-title").textContent = titles[page] || page;
  if (page === "history")   loadRideHistory();
  if (page === "tracking")  checkActiveRide();
  if (page === "wallet")    loadTransactions();
  closeSidebar();
}

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("open");
}
function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
}

function toggleNotif() {
  document.getElementById("notif-panel").classList.toggle("hidden");
}

// ============================================================
// DASHBOARD STATS
// ============================================================
async function loadDashboardStats() {
  if (!currentUser) return;
  const { data } = await sb.from("rides")
    .select("*")
    .eq("user_id", currentUser.id)
    .eq("status", "completed");

  if (data) {
    allRides = data;
    const totalSpent = data.reduce((s, r) => s + (r.fare || 0), 0);
    const totalKm    = data.reduce((s, r) => s + (r.distance_km || 0), 0);
    const avgRating  = data.length ? (data.reduce((s,r) => s + (r.user_rating || 5), 0) / data.length).toFixed(1) : "5.0";
    document.getElementById("stat-rides").textContent = data.length;
    document.getElementById("stat-spent").textContent = "₹" + totalSpent.toFixed(0);
    document.getElementById("stat-rating").textContent = avgRating;
    document.getElementById("stat-km").textContent = totalKm.toFixed(1) + " km";
    renderRecentRides(data.slice(0,5));
  }
}

function renderRecentRides(rides) {
  const el = document.getElementById("recent-rides-list");
  if (!rides.length) { el.innerHTML = `<div class="empty-state"><i class="fas fa-road"></i><p>No rides yet.</p></div>`; return; }
  el.innerHTML = rides.map(r => rideItemHTML(r)).join("");
}

function rideItemHTML(r) {
  const statusClass = { completed:"status-completed", cancelled:"status-cancelled", active:"status-active" }[r.status] || "status-active";
  const iconBg = r.status === "completed" ? "linear-gradient(135deg,#10B981,#059669)" : r.status === "cancelled" ? "linear-gradient(135deg,#EF4444,#B91C1C)" : "linear-gradient(135deg,#F5C518,#EF4444)";
  return `
  <div class="ride-item">
    <div class="ride-icon" style="background:${iconBg}"><i class="fas fa-car"></i></div>
    <div class="ride-detail">
      <div class="ride-route"><i class="fas fa-circle-dot" style="color:#10B981;font-size:.6rem"></i> ${r.pickup} &rarr; <i class="fas fa-location-dot" style="color:#EF4444;font-size:.6rem"></i> ${r.dropoff}</div>
      <div class="ride-meta"><i class="fas fa-clock"></i> ${new Date(r.created_at).toLocaleDateString()} · ${r.ride_type || "economy"} · ${r.distance_km || 0} km</div>
    </div>
    <div style="text-align:right">
      <div class="ride-amount">₹${r.fare || 0}</div>
      <span class="status-badge ${statusClass}">${r.status}</span>
    </div>
  </div>`;
}

// ============================================================
// BOOK RIDE
// ============================================================
function selectRideType(el, type) {
  document.querySelectorAll(".ride-type-card").forEach(c => c.classList.remove("active"));
  el.classList.add("active");
  selectedRideType = type;
  const fareBox = document.getElementById("fare-box");
  if (fareBox.style.display !== "none") estimateFare();
}

function estimateFare() {
  const pickup  = document.getElementById("pickup").value.trim();
  const dropoff = document.getElementById("dropoff").value.trim();
  if (!pickup || !dropoff) { showToast("⚠️ Enter pickup and drop-off locations.", "error"); return; }

  // Simulate distance (random 2–25 km for demo; replace with Google Maps API)
  const km    = parseFloat((2 + Math.random() * 23).toFixed(1));
  const eta   = Math.ceil(km * 2.5) + " min";
  const fare  = (km * FARE_RATES[selectedRideType]).toFixed(0);

  document.getElementById("est-distance").textContent = km + " km";
  document.getElementById("est-eta").textContent      = eta;
  document.getElementById("est-fare").textContent     = "₹" + fare;
  document.getElementById("fare-box").style.display   = "block";
  document.getElementById("book-btn").style.display   = "flex";
  document.getElementById("book-btn").dataset.fare    = fare;
  document.getElementById("book-btn").dataset.km      = km;
}

async function bookRide() {
  const pickup  = document.getElementById("pickup").value.trim();
  const dropoff = document.getElementById("dropoff").value.trim();
  const fare    = parseFloat(document.getElementById("book-btn").dataset.fare);
  const km      = parseFloat(document.getElementById("book-btn").dataset.km);
  const payment = document.getElementById("payment-method").value;
  const msg     = document.getElementById("book-msg");

  if (!pickup || !dropoff) { msg.textContent = "⚠️ Fill in locations first."; return; }
  if (!currentUser) { msg.textContent = "⚠️ Please login."; return; }

  msg.textContent = "⏳ Finding driver…";

  // Random demo driver
  const drivers = ["Rajesh K.", "Sunil M.", "Arjun P.", "Deepak T.", "Vijay R."];
  const driver  = drivers[Math.floor(Math.random() * drivers.length)];

  const rideData = {
    user_id: currentUser.id,
    pickup, dropoff,
    ride_type: selectedRideType,
    fare, distance_km: km,
    payment_method: payment,
    driver_name: driver,
    status: "active",
    eta_minutes: Math.ceil(km * 2.5)
  };

  const { data, error } = await sb.from("rides").insert(rideData).select().single();
  if (error) { msg.textContent = "❌ Booking failed: " + error.message; return; }

  currentRide = data;
  // Deduct from wallet if wallet payment
  if (payment === "wallet") {
    walletBalance = Math.max(0, walletBalance - fare);
    await sb.from("profiles").update({ wallet_balance: walletBalance }).eq("id", currentUser.id);
    document.getElementById("wallet-balance").textContent = walletBalance.toFixed(2);
    await sb.from("transactions").insert({ user_id: currentUser.id, type: "debit", amount: fare, description: `Ride: ${pickup} → ${dropoff}` });
  }

  msg.textContent = "";
  showToast("🚖 Driver assigned: " + driver, "success");
  setTimeout(() => { showPage("tracking"); checkActiveRide(); }, 1200);
}

// ============================================================
// TRACKING
// ============================================================
async function checkActiveRide() {
  if (!currentUser) return;
  const { data } = await sb.from("rides")
    .select("*")
    .eq("user_id", currentUser.id)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (data) {
    currentRide = data;
    document.getElementById("no-active-ride").classList.add("hidden");
    document.getElementById("active-ride-tracker").classList.remove("hidden");
    document.getElementById("track-driver-name").textContent = data.driver_name || "Driver";
    document.getElementById("track-eta").textContent = (data.eta_minutes || 5) + " min";
    simulateRideProgress();
  } else {
    document.getElementById("no-active-ride").classList.remove("hidden");
    document.getElementById("active-ride-tracker").classList.add("hidden");
  }
}

function simulateRideProgress() {
  // Step 1 already done. Advance step 3 after delay (demo only)
  setTimeout(() => { activateStep(3); }, 8000);
  setTimeout(() => { activateStep(4); completeRideFlow(); }, 20000);
}

function activateStep(n) {
  for (let i = 1; i < n; i++) {
    const s = document.getElementById("step-" + i);
    if (s) { s.classList.remove("active"); s.classList.add("done"); }
  }
  const curr = document.getElementById("step-" + n);
  if (curr) { curr.classList.add("active"); }
}

async function completeRideFlow() {
  if (!currentRide) return;
  await sb.from("rides").update({ status: "completed" }).eq("id", currentRide.id);
  showToast("✅ Ride completed!", "success");
  setTimeout(() => {
    document.getElementById("rating-modal").classList.remove("hidden");
  }, 1500);
}

async function cancelRide() {
  if (!currentRide) return;
  await sb.from("rides").update({ status: "cancelled" }).eq("id", currentRide.id);
  currentRide = null;
  showToast("🚫 Ride cancelled.", "info");
  checkActiveRide();
}

// ============================================================
// HISTORY
// ============================================================
async function loadRideHistory() {
  if (!currentUser) return;
  const { data } = await sb.from("rides")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });
  allRides = data || [];
  renderHistory(allRides);
}

function renderHistory(rides) {
  const el = document.getElementById("history-list");
  if (!rides.length) { el.innerHTML = `<div class="empty-state"><i class="fas fa-inbox"></i><p>No rides found.</p></div>`; return; }
  el.innerHTML = rides.map(r => rideItemHTML(r)).join("");
}

function filterHistory(status, btn) {
  document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  const filtered = status === "all" ? allRides : allRides.filter(r => r.status === status);
  renderHistory(filtered);
}

// ============================================================
// WALLET
// ============================================================
async function loadTransactions() {
  if (!currentUser) return;
  const { data } = await sb.from("transactions")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });
  const el = document.getElementById("transactions-list");
  if (!data || !data.length) { el.innerHTML = `<div class="empty-state"><i class="fas fa-file-invoice"></i><p>No transactions yet.</p></div>`; return; }
  el.innerHTML = data.map(t => `
    <div class="ride-item">
      <div class="ride-icon" style="background:${t.type==='credit'?'linear-gradient(135deg,#10B981,#059669)':'linear-gradient(135deg,#EF4444,#B91C1C)'}">
        <i class="fas fa-${t.type==='credit'?'arrow-down':'arrow-up'}"></i>
      </div>
      <div class="ride-detail">
        <div class="ride-route">${t.description || (t.type === 'credit' ? 'Money Added' : 'Ride Payment')}</div>
        <div class="ride-meta"><i class="fas fa-clock"></i> ${new Date(t.created_at).toLocaleDateString()}</div>
      </div>
      <div class="ride-amount" style="color:${t.type==='credit'?'var(--green)':'var(--red)'}">
        ${t.type==='credit'?'+':'-'}₹${t.amount}
      </div>
    </div>`).join("");
}

async function addMoney() {
  const amount = parseFloat(prompt("Enter amount to add (₹):"));
  if (!amount || isNaN(amount) || amount <= 0) return;
  walletBalance += amount;
  await sb.from("profiles").update({ wallet_balance: walletBalance }).eq("id", currentUser.id);
  await sb.from("transactions").insert({ user_id: currentUser.id, type: "credit", amount, description: "Wallet Top-Up" });
  document.getElementById("wallet-balance").textContent = walletBalance.toFixed(2);
  loadTransactions();
  showToast("✅ ₹" + amount + " added to wallet!", "success");
}

// ============================================================
// PROFILE
// ============================================================
async function updateProfile() {
  const name  = document.getElementById("profile-name").value.trim();
  const phone = document.getElementById("profile-phone").value.trim();
  const msg   = document.getElementById("profile-msg");
  if (!name) { msg.textContent = "⚠️ Name cannot be empty."; return; }
  const { error } = await sb.from("profiles").update({ name, phone }).eq("id", currentUser.id);
  if (error) { msg.textContent = "❌ " + error.message; return; }
  currentProfile.name = name;
  document.getElementById("welcome-name").textContent = "Welcome, " + name + "!";
  msg.textContent = "✅ Profile updated!";
  showToast("✅ Profile saved!", "success");
  setTimeout(() => msg.textContent = "", 3000);
}

// ============================================================
// RATING
// ============================================================
function setRating(n) {
  selectedRating = n;
  document.querySelectorAll("#star-rating i").forEach((s, i) => {
    s.classList.toggle("active", i < n);
  });
}

async function submitRating() {
  if (!currentRide || !selectedRating) { showToast("Please select stars.", "error"); return; }
  const comment = document.getElementById("rating-comment").value;
  await sb.from("rides").update({ user_rating: selectedRating, user_comment: comment }).eq("id", currentRide.id);
  currentRide = null; selectedRating = 0;
  document.getElementById("rating-modal").classList.add("hidden");
  showToast("⭐ Thanks for your rating!", "success");
  loadDashboardStats();
  showPage("dashboard");
}

function closeModal() {
  document.getElementById("rating-modal").classList.add("hidden");
  showPage("dashboard");
}

// ============================================================
// TOAST
// ============================================================
function showToast(msg, type = "info") {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = `toast show ${type}`;
  setTimeout(() => t.classList.remove("show"), 3500);
}

// ============================================================
// INIT — CHECK SESSION ON LOAD
// ============================================================
async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    currentUser = session.user;
    await loadProfile();
    enterApp();
  }
  // Listen for auth changes (email confirmation etc.)
  sb.auth.onAuthStateChange(async (event, session) => {
    if (event === "SIGNED_IN" && session && !currentUser) {
      currentUser = session.user;
      await loadProfile();
      enterApp();
    }
  });
}

// ============================================================
// CLOSE PANELS ON OUTSIDE CLICK
// ============================================================
document.addEventListener("click", e => {
  const panel = document.getElementById("notif-panel");
  const btn   = document.querySelector(".notif-btn");
  if (!panel.classList.contains("hidden") && !panel.contains(e.target) && !btn.contains(e.target)) {
    panel.classList.add("hidden");
  }
  const sidebar  = document.getElementById("sidebar");
  const menuBtn  = document.querySelector(".menu-btn");
  if (window.innerWidth <= 900 && sidebar.classList.contains("open") && !sidebar.contains(e.target) && !menuBtn.contains(e.target)) {
    sidebar.classList.remove("open");
  }
});

init();