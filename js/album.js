import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/* ===== CONFIG ===== */
const SUPABASE_URL = "https://hyjqapbuaaiuwbfqfixt.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh5anFhcGJ1YWFpdXdiZnFmaXh0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjcyOTk0MjEsImV4cCI6MjA4Mjg3NTQyMX0.dFBXTZbgqn3nVqzWmWzbRE7N2I0Z08bBWmC7qxyXhfM";
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const BUCKET = "ef-photos";
const MODELS_URL = "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights";
const MATCH_THRESHOLD = 0.49;
/* ================== */

/* DOM */
const $ = (q) => document.querySelector(q);
const efAuth = $("#efAuth"),
  efApp = $("#efApp"),
  efUserBox = $("#efUserBox");
const efEmail = $("#efEmail"),
  efPass = $("#efPass"),
  efLogin = $("#efLogin"),
  efSignup = $("#efSignup"),
  efAuthMsg = $("#efAuthMsg");

const efEvent = $("#efEvent"),
  efCams = $("#efCams"),
  efDays = $("#efDays"),
  efGrid = $("#efGrid"),
  efEmpty = $("#efEmpty");

// face
const efPanel = $("#efPanel"),
  efOpen = $("#efOpen"),
  efClose = $("#efClose"),
  efCam = $("#efCam"),
  efShot = $("#efShot"),
  efFind = $("#efFind"),
  efClear = $("#efClear"),
  efFaceStatus = $("#efFaceStatus"),
  efAva = $("#efAva");
const video = $("#efVideo"),
  canvas = $("#efCanvas");

/* STATE */
let loadedModels = false,
  stream = null,
  refDescriptor = null;
let eventsMap = new Map();
let selected = { event: null, camarote: null, day: null, days: [] };

/* HELPERS */
function showApp(session) {
  efAuth.classList.add("ef-hide");
  efApp.classList.remove("ef-hide");
  efUserBox.innerHTML = `<div style="text-align:right">
    <div>${session.user.email}</div>
    <button id="efOut" class="ef-btn sm" style="margin-top:6px">Sair</button>
  </div>`;
  $("#efOut").onclick = async () => {
    await supabase.auth.signOut();
    location.reload();
  };
}
function showLogin() {
  efAuth.classList.remove("ef-hide");
  efApp.classList.add("ef-hide");
  efUserBox.innerHTML = "";
}
async function ensureModels() {
  if (loadedModels) return;
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODELS_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODELS_URL),
  ]);
  loadedModels = true;
}
function renderSkeleton(n = 12) {
  efGrid.innerHTML = "";
  efEmpty.classList.add("ef-hide");
  for (let i = 0; i < n; i++) {
    const s = document.createElement("div");
    s.className = "ef-skel";
    efGrid.appendChild(s);
  }
}
function clearBadges() {
  document.querySelectorAll(".ef-badge").forEach((b) => b.remove());
}
function publicUrl(path) {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
function listPath(path) {
  return supabase.storage
    .from(BUCKET)
    .list(path, { limit: 200, sortBy: { column: "name", order: "asc" } });
}
const slugify = (t) =>
  (t || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/* AUTH */
async function getSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) showApp(session);
  else showLogin();
}
efLogin.onclick = async () => {
  efAuthMsg.textContent = "";
  const email = efEmail.value.trim(),
    password = efPass.value.trim();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    efAuthMsg.textContent = error.message;
    return;
  }
  showApp(data.session);
  await initFilters();
};
efSignup.onclick = async () => {
  efAuthMsg.textContent = "";
  const email = efEmail.value.trim(),
    password = efPass.value.trim();
  const { error } = await supabase.auth.signUp({ email, password });
  efAuthMsg.textContent = error
    ? error.message
    : "Verifique seu e-mail para confirmar a conta.";
};

/* DATA LOADERS */
async function loadEvents() {
  const { data, error } = await supabase
    .from("ef_events")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.warn(error);
    return [];
  }
  return data || [];
}
async function loadCamarotes(event_id) {
  const { data, error } = await supabase
    .from("ef_camarotes")
    .select("*")
    .eq("event_id", event_id)
    .order("name");
  if (error) {
    console.warn(error);
    return [];
  }
  return data || [];
}
async function loadDays(event_id, camarote_id) {
  const { data, error } = await supabase
    .from("ef_albums")
    .select("day")
    .eq("event_id", event_id)
    .eq("camarote_id", camarote_id)
    .order("day");
  if (error) {
    console.warn(error);
    return [];
  }
  return (data || []).map((d) => d.day);
}

/* RENDER */
function renderEvents(list) {
  eventsMap.clear();
  efEvent.innerHTML = "";
  if (!list.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "— crie um evento em ef_events —";
    efEvent.appendChild(opt);
    selected.event = null;
    return;
  }
  for (const e of list) {
    eventsMap.set(e.id, e);
    const opt = document.createElement("option");
    opt.value = e.id;
    opt.textContent = e.name || "(sem nome)";
    efEvent.appendChild(opt);
  }
  selected.event = list[0];
  efEvent.value = list[0].id;
}

function renderCamarotes(list) {
  efCams.innerHTML = "";
  if (!list.length) {
    efCams.innerHTML = `<div class="ef-muted">Sem camarotes neste evento.</div>`;
    return;
  }
  for (const c of list) {
    const card = document.createElement("div");
    card.className = "ef-cam";
    card.dataset.id = c.id;
    const img = document.createElement("img");
    img.className = "ef-cover";
    img.src =
      c.cover_url ||
      "https://picsum.photos/600/300?grayscale&random=" +
        encodeURIComponent(c.id);
    const info = document.createElement("div");
    info.className = "ef-info";
    info.innerHTML = `<strong>${
      c.name || "Camarote"
    }</strong><span class="ef-muted">${c.slug || ""}</span>`;
    card.appendChild(img);
    card.appendChild(info);
    card.addEventListener("click", async () => {
      document
        .querySelectorAll(".ef-cam")
        .forEach((el) => el.classList.remove("active"));
      card.classList.add("active");
      selected.camarote = c;
      selected.day = null;
      selected.days = await loadDays(selected.event.id, c.id);
      renderDays(selected.days);
      await loadPhotosAllDays();
    });
    efCams.appendChild(card);
  }
}

function renderDays(days) {
  efDays.innerHTML = "";
  // chip "Todos"
  const all = document.createElement("div");
  all.className = "ef-chip" + (selected.day ? "" : " active");
  all.textContent = "Todos";
  all.onclick = async () => {
    selected.day = null;
    document
      .querySelectorAll(".ef-chip")
      .forEach((x) => x.classList.remove("active"));
    all.classList.add("active");
    await loadPhotosAllDays();
  };
  efDays.appendChild(all);

  for (const d of days) {
    const chip = document.createElement("div");
    chip.className = "ef-chip";
    const ddmm = new Date(d).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
    });
    chip.innerHTML = `${ddmm} <span class="ef-sub">${d}</span>`;
    chip.onclick = async () => {
      selected.day = d;
      document
        .querySelectorAll(".ef-chip")
        .forEach((x) => x.classList.remove("active"));
      chip.classList.add("active");
      await loadPhotosDay(d);
    };
    efDays.appendChild(chip);
  }
}

async function loadPhotosAllDays() {
  if (!selected.event || !selected.camarote) {
    efGrid.innerHTML = "";
    return;
  }
  renderSkeleton(12);
  clearBadges();
  const evPath =
    selected.event.folder ||
    selected.event.slug ||
    slugify(selected.event.name);
  const camPath =
    selected.camarote.folder ||
    selected.camarote.slug ||
    slugify(selected.camarote.name);
  let items = [];
  for (const d of selected.days) {
    const base = `${evPath}/${camPath}/${d}`;
    const { data: files } = await listPath(base);
    (files || []).forEach((f) => {
      if (!f.name.startsWith(".")) items.push(`${base}/${f.name}`);
    });
  }
  efGrid.innerHTML = "";
  if (!items.length) {
    efEmpty.classList.remove("ef-hide");
    return;
  }
  efEmpty.classList.add("ef-hide");
  for (const p of items) {
    const card = document.createElement("div");
    card.className = "ef-thumb";
    const img = new Image();
    img.loading = "lazy";
    img.src = publicUrl(p);
    card.appendChild(img);
    efGrid.appendChild(card);
  }
}

async function loadPhotosDay(day) {
  renderSkeleton(12);
  clearBadges();
  const evPath =
    selected.event.folder ||
    selected.event.slug ||
    slugify(selected.event.name);
  const camPath =
    selected.camarote.folder ||
    selected.camarote.slug ||
    slugify(selected.camarote.name);
  const base = `${evPath}/${camPath}/${day}`;
  const { data: files, error } = await listPath(base);
  if (error || !files?.length) {
    efGrid.innerHTML = "";
    efEmpty.classList.remove("ef-hide");
    efEmpty.textContent = error
      ? "Erro ao listar: " + error.message
      : "Sem imagens nesse dia.";
    return;
  }
  efEmpty.classList.add("ef-hide");
  efGrid.innerHTML = "";
  for (const f of files) {
    if (f.name.startsWith(".")) continue;
    const card = document.createElement("div");
    card.className = "ef-thumb";
    const img = new Image();
    img.loading = "lazy";
    img.src = publicUrl(`${base}/${f.name}`);
    card.appendChild(img);
    efGrid.appendChild(card);
  }
}

/* FACE */
efOpen.onclick = () => efPanel.classList.remove("ef-hide");
efClose.onclick = () => efPanel.classList.add("ef-hide");
efCam.onclick = async () => {
  try {
    await ensureModels();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
    });
    video.srcObject = stream;
    efShot.disabled = false;
  } catch (e) {
    alert("Não foi possível abrir a câmera (HTTPS/permissão).");
  }
};
efShot.onclick = async () => {
  await ensureModels();
  const w = video.videoWidth,
    h = video.videoHeight;
  if (!w || !h) {
    alert("Câmera iniciando... Tente de novo.");
    return;
  }
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(video, 0, 0, w, h);
  const det = await faceapi
    .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();
  if (!det) {
    alert("Não encontrei seu rosto. Ajuste luz/posição e tente novamente.");
    refDescriptor = null;
    efFind.disabled = true;
    efClear.disabled = true;
    efFaceStatus.textContent = "Nenhuma selfie";
    efAva.innerHTML = "";
    return;
  }
  refDescriptor = det.descriptor;
  efFind.disabled = false;
  efClear.disabled = true; // só ativa limpar após buscar
  efFaceStatus.textContent = "Rosto capturado";
  const preview = new Image();
  preview.src = canvas.toDataURL("image/jpeg", 0.8);
  efAva.innerHTML = "";
  efAva.appendChild(preview);
  efPanel.classList.add("ef-hide");
};
efClear.onclick = () => {
  refDescriptor = null;
  clearBadges();
  efFind.disabled = true;
  efClear.disabled = true;
  efFaceStatus.textContent = "Nenhuma selfie";
  efAva.innerHTML = "";
};
efFind.onclick = async () => {
  if (!refDescriptor) return alert("Capture uma selfie primeiro.");
  await ensureModels();
  efFind.disabled = true;
  const thumbs = Array.from(document.querySelectorAll(".ef-thumb"));
  let matches = 0;
  for (const t of thumbs) {
    const img = t.querySelector("img");
    if (!img.complete)
      await new Promise((r) => img.addEventListener("load", r, { once: true }));
    const dets = await faceapi
      .detectAllFaces(img, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceDescriptors();
    let found = false;
    for (const d of dets) {
      const dist = faceapi.euclideanDistance(refDescriptor, d.descriptor);
      if (dist < MATCH_THRESHOLD) {
        found = true;
        break;
      }
    }
    t.querySelector(".ef-badge")?.remove();
    if (found) {
      matches++;
      const b = document.createElement("div");
      b.className = "ef-badge";
      b.textContent = "Parece você";
      t.appendChild(b);
    }
  }
  efClear.disabled = false;
  alert(
    matches
      ? `Encontrei ${matches} foto(s).`
      : "Não encontrei fotos parecidas nesta seleção."
  );
  efFind.disabled = false;
};

/* INIT */
async function initFilters() {
  const events = await loadEvents();
  renderEvents(events);
  if (!selected.event) return;
  const cams = await loadCamarotes(selected.event.id);
  renderCamarotes(cams);
  // auto-seleciona o primeiro camarote
  document.querySelector(".ef-cam")?.click();
}
efEvent.onchange = async (e) => {
  const id = e.target.value;
  selected.event = eventsMap.get(id) || null;
  selected.camarote = null;
  selected.day = null;
  selected.days = [];
  efCams.innerHTML = "";
  efDays.innerHTML = "";
  efGrid.innerHTML = "";
  efEmpty.classList.add("ef-hide");
  if (!selected.event) return;
  const cams = await loadCamarotes(selected.event.id);
  renderCamarotes(cams);
};

window.addEventListener("load", async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) {
    showApp(session);
    await initFilters();
  } else {
    showLogin();
  }
});
