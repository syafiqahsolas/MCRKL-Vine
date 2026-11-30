
// ==========================================================
// MCR ZINE — app.js (The Black Parade — Kuala Lumpur)
// Vanilla JS + Firebase v10+ modular SDK + Simulation Mode
// ==========================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  serverTimestamp,
  query,
  where,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

// ---------- 0. SIMULATION TOGGLE ----------
// Set to `true` to run a full local simulation with KL sample entries & 2-page submissions.
// Set to `false` once you paste your real Firebase config below.
const DEMO_MODE = true;

// ---------- 1. PASTE YOUR FIREBASE CONFIG HERE ----------
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};
// ---------------------------------------------------------

let db = null;
let storage = null;

if (!DEMO_MODE) {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  storage = getStorage(app);
}

const ENTRIES_COLLECTION = "entries";

// Chapters, in zine order. `key` is what's stored in Firestore.
const CHAPTERS = [
  { key: "fanproject", label: "Fan Project" },
  { key: "freebies", label: "Freebies" },
  { key: "preshow", label: "Pre-Show" },
  { key: "mainset", label: "Main Setlist" },
  { key: "encore", label: "Encore & Post-Show" },
  { key: "memories", label: "Memories & Notes" },
];
const CHAPTER_KEYS = CHAPTERS.map((c) => c.key);

const MAX_PAGES_PER_SUBMISSION = 2;
const MAX_VIDEO_CLIP_SECONDS = 16;
const MAX_RAW_INPUT_BYTES = 60 * 1024 * 1024;
const MAX_FALLBACK_RAW_BYTES = 5 * 1024 * 1024;
const TARGET_VIDEO_WIDTH = 640;
const VIDEO_FPS = 24;
const VIDEO_BITRATE = 700_000;
const AUDIO_BITRATE = 96_000;

// ================= KUALA LUMPUR SIMULATION DATA =================
const SAMPLE_ENTRIES = [
  {
    id: "sim-kl-fp-1",
    createdAt: { toMillis: () => Date.now() - 1000 * 60 * 60 * 36 },
    author: "@kl_parade_lights",
    chapters: ["fanproject", "mainset"],
    momentTag: "KL • Famous Last Words",
    story: "Holding up the gold-edged fan project cards in Kuala Lumpur while the whole crowd sang every single line back gave me goosebumps from head to toe. Everyone around us—complete strangers five minutes earlier—was passing extra cards down the row and cheering together like old friends.",
    photoUrls: ["https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=700&q=80"],
    videoUrl: null,
    videoClipUrl: null,
    approved: true,
  },
  {
    id: "sim-kl-free-1",
    createdAt: { toMillis: () => Date.now() - 1000 * 60 * 60 * 28 },
    author: "@bkt_bintang_kandi",
    chapters: ["freebies", "preshow"],
    momentTag: "KL • Pre-Show Bracelet Swap",
    story: "Brought 55 beaded bracelets inspired by The Sharpest Lives and Disenchanted to trade before doors—met the sweetest group of KL fans and traded sticker sheets!",
    photoUrls: [],
    videoUrl: null,
    videoClipUrl: null,
    approved: true,
  },
  {
    id: "sim-kl-pre-1",
    createdAt: { toMillis: () => Date.now() - 1000 * 60 * 60 * 22 },
    author: "@subang_queue_diary",
    chapters: ["preshow"],
    momentTag: "KL • Soundcheck & Line Friends",
    story: "Queued under the afternoon heat sharing iced teh tarik, fan banners, and Black Parade setlist predictions with the people next to us.",
    photoUrls: ["https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=700&q=80"],
    videoUrl: null,
    videoClipUrl: null,
    approved: true,
  },
  {
    id: "sim-kl-main-1",
    createdAt: { toMillis: () => Date.now() - 1000 * 60 * 60 * 14 },
    author: "@ampang_pit_kid",
    chapters: ["mainset"],
    momentTag: "KL • The End. / Dead!",
    story: "From the opening marching snare to the brass hits on Dead!, the energy in KL never dipped for a second. Our entire row jumped in sync and sang every bridge at top volume.",
    photoUrls: [
      "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=700&q=80",
      "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=700&q=80",
    ],
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    videoClipUrl: null,
    approved: true,
  },
  {
    id: "sim-kl-enc-1",
    createdAt: { toMillis: () => Date.now() - 1000 * 60 * 60 * 8 },
    author: "@lrt_encore_kl",
    chapters: ["encore"],
    momentTag: "KL • Helena Encore & Train Ride",
    story: "So long and goodnight echoing through the hall—and half the LRT carriage still humming the chorus on the ride home!",
    photoUrls: ["https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=700&q=80"],
    videoUrl: null,
    videoClipUrl: null,
    approved: true,
  },
  {
    id: "sim-kl-mem-1",
    createdAt: { toMillis: () => Date.now() - 1000 * 60 * 60 * 3 },
    author: "@cheras_killjoy",
    chapters: ["memories"],
    momentTag: "KL • Years in the Making",
    story: "I first listened to The Black Parade on repeat in secondary school. Hearing it live in Kuala Lumpur finally closed a chapter I didn't know I was still carrying.",
    photoUrls: [],
    videoUrl: null,
    videoClipUrl: null,
    approved: true,
  },
];

// ================= STATE =================
let allEntries = [];
let currentFilter = "all";
let currentSort = "newest";

const pagePhotoFiles = new WeakMap();
const pageVideoFiles = new WeakMap();

// ================= DOM REFS =================
const demoBanner = document.getElementById("demoBanner");
const tocToggle = document.getElementById("tocToggle");
const tocNav = document.getElementById("tocNav");
const tocSubmitLink = document.getElementById("tocSubmitLink");

const filterGroup = document.getElementById("filterGroup");
const sortToggle = document.getElementById("sortToggle");
const entriesStatus = document.getElementById("entriesStatus");

const grids = {};
const chapterBlocks = {};
CHAPTER_KEYS.forEach((key) => {
  grids[key] = document.getElementById(`grid-${key}`);
});
["freebies", "preshow", "mainset", "encore", "memories"].forEach((key) => {
  chapterBlocks[key] = document.getElementById(`chapter-${key}`);
});

const modalOverlay = document.getElementById("submitModalOverlay");
const modalClose = document.getElementById("submitModalClose");
const fab = document.getElementById("fabSubmit");

const entryForm = document.getElementById("entryForm");
const fieldAuthor = document.getElementById("fieldAuthor");
const pagesContainer = document.getElementById("pagesContainer");
const addPageBtn = document.getElementById("addPageBtn");
const pageBlockTemplate = document.getElementById("pageBlockTemplate");
const formError = document.getElementById("formError");
const formSuccess = document.getElementById("formSuccess");
const submitBtn = document.getElementById("submitBtn");

if (DEMO_MODE && demoBanner) {
  demoBanner.hidden = false;
}

// ================= TABLE OF CONTENTS =================

tocToggle.addEventListener("click", () => {
  const isOpen = tocNav.classList.toggle("is-open");
  tocToggle.setAttribute("aria-expanded", String(isOpen));
});

document.querySelectorAll("[data-scroll], [data-filter]").forEach((el) => {
  el.addEventListener("click", (e) => {
    const filterValue = el.getAttribute("data-filter");
    const scrollTarget = el.getAttribute("data-scroll");

    if (filterValue) {
      e.preventDefault();
      applyFilter(filterValue);
    }
    if (scrollTarget) {
      e.preventDefault();
      document
        .getElementById(scrollTarget)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (filterValue) {
      document
        .getElementById("entries-section")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (window.innerWidth < 640) {
      tocNav.classList.remove("is-open");
      tocToggle.setAttribute("aria-expanded", "false");
    }
  });
});

tocSubmitLink.addEventListener("click", (e) => {
  e.preventDefault();
  openModal();
});

// ================= FILTER + SORT BAR =================

filterGroup.addEventListener("click", (e) => {
  const btn = e.target.closest(".filter-btn");
  if (!btn) return;
  applyFilter(btn.getAttribute("data-filter"));
});

sortToggle.addEventListener("change", () => {
  currentSort = sortToggle.value;
  renderEntries();
});

function applyFilter(value) {
  currentFilter = value;
  filterGroup.querySelectorAll(".filter-btn").forEach((b) => {
    b.classList.toggle("is-active", b.getAttribute("data-filter") === value);
  });
  renderEntries();
}

// ================= MODAL =================

function openModal() {
  modalOverlay.hidden = false;
  fieldAuthor.focus();
}
function closeModal() {
  modalOverlay.hidden = true;
}

fab.addEventListener("click", openModal);
modalClose.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

// ================= MULTI-PAGE FORM =================

function getPageBlocks() {
  return Array.from(pagesContainer.children);
}

function addPageBlock() {
  if (getPageBlocks().length >= MAX_PAGES_PER_SUBMISSION) return;

  const fragment = pageBlockTemplate.content.cloneNode(true);
  const pageEl = fragment.querySelector(".page-block");
  pagesContainer.appendChild(pageEl);

  wirePageBlock(pageEl);
  renumberPages();
  updateAddButtonState();
}

function removePageBlock(pageEl) {
  pagePhotoFiles.delete(pageEl);
  pageVideoFiles.delete(pageEl);
  pageEl.remove();
  renumberPages();
  updateAddButtonState();
}

function renumberPages() {
  const blocks = getPageBlocks();
  blocks.forEach((pageEl, index) => {
    pageEl.querySelector(".page-number").textContent = String(index + 1);
    const removeBtn = pageEl.querySelector(".remove-page-btn");
    removeBtn.hidden = blocks.length <= 1;
  });
}

function updateAddButtonState() {
  const atMax = getPageBlocks().length >= MAX_PAGES_PER_SUBMISSION;
  addPageBtn.disabled = atMax;
  addPageBtn.textContent = atMax
    ? `Maximum ${MAX_PAGES_PER_SUBMISSION} pages per submission`
    : "+ Add another page (Page 2)";
}

function wirePageBlock(pageEl) {
  pagePhotoFiles.set(pageEl, []);

  pageEl.querySelector(".remove-page-btn").addEventListener("click", () => {
    removePageBlock(pageEl);
  });

  const photoInput = pageEl.querySelector(".field-photos");
  const previewRow = pageEl.querySelector(".photo-preview-row");
  photoInput.addEventListener("change", () => {
    const files = Array.from(photoInput.files || []);
    pagePhotoFiles.set(pageEl, files);
    previewRow.innerHTML = "";
    files.forEach((file) => {
      const img = document.createElement("img");
      img.src = URL.createObjectURL(file);
      img.alt = "Selected photo preview";
      previewRow.appendChild(img);
    });
  });

  const videoFileInput = pageEl.querySelector(".field-videoFile");
  const videoErrorEl = pageEl.querySelector(".video-error");
  const videoStatusEl = pageEl.querySelector(".video-status");
  const videoPreviewEl = pageEl.querySelector(".video-preview");

  videoFileInput.addEventListener("change", async () => {
    videoErrorEl.hidden = true;
    videoStatusEl.hidden = true;
    videoPreviewEl.hidden = true;
    pageVideoFiles.delete(pageEl);

    const file = videoFileInput.files?.[0];
    if (!file) return;

    if (file.size > MAX_RAW_INPUT_BYTES) {
      videoFileInput.value = "";
      videoErrorEl.textContent = "That file is too large to process here — please trim it first.";
      videoErrorEl.hidden = false;
      return;
    }

    const durationCheck = await checkVideoDuration(file);
    if (!durationCheck.ok) {
      videoFileInput.value = "";
      videoErrorEl.textContent = durationCheck.message;
      videoErrorEl.hidden = false;
      return;
    }

    videoStatusEl.hidden = false;
    videoStatusEl.textContent = "Compressing clip in your browser…";

    let result = null;
    try {
      result = await compressVideoClip(file);
    } catch (err) {
      console.error("Video compression failed, trying raw fallback:", err);
    }

    if (!result) {
      if (file.size > MAX_FALLBACK_RAW_BYTES) {
        videoFileInput.value = "";
        videoStatusEl.hidden = true;
        const capMb = (MAX_FALLBACK_RAW_BYTES / (1024 * 1024)).toFixed(0);
        videoErrorEl.textContent = `Your browser can't compress video here, and this clip is too large to upload as-is (max ${capMb}MB uncompressed). Try a shorter clip, a smaller export, or paste a link instead.`;
        videoErrorEl.hidden = false;
        return;
      }
      result = { blob: file, mimeType: file.type || "video/mp4" };
    }

    pageVideoFiles.set(pageEl, result);
    videoStatusEl.hidden = true;
    videoPreviewEl.src = URL.createObjectURL(result.blob);
    videoPreviewEl.hidden = false;
  });
}

addPageBtn.addEventListener("click", addPageBlock);
addPageBlock();

// ================= IMAGE COMPRESSION (canvas -> WebP) =================

const MAX_DIMENSION = 1600;
const TARGET_MAX_BYTES = 250 * 1024;

async function compressImageToWebp(file) {
  const bitmap = await createImageBitmap(file);

  let { width, height } = bitmap;
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const scale = MAX_DIMENSION / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, width, height);

  let quality = 0.82;
  let blob = await canvasToWebpBlob(canvas, quality);

  let attempts = 0;
  while (blob.size > TARGET_MAX_BYTES && quality > 0.35 && attempts < 6) {
    quality -= 0.12;
    blob = await canvasToWebpBlob(canvas, quality);
    attempts += 1;
  }

  if (blob.size > TARGET_MAX_BYTES * 1.3) {
    const shrink = document.createElement("canvas");
    shrink.width = Math.round(width * 0.85);
    shrink.height = Math.round(height * 0.85);
    shrink.getContext("2d").drawImage(canvas, 0, 0, shrink.width, shrink.height);
    blob = await canvasToWebpBlob(shrink, Math.max(quality, 0.5));
  }

  return blob;
}

function canvasToWebpBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/webp", quality);
  });
}

// ================= SHORT VIDEO CLIP: DURATION & COMPRESSION =================

function checkVideoDuration(file) {
  return new Promise((resolve) => {
    const probe = document.createElement("video");
    probe.preload = "metadata";
    const objectUrl = URL.createObjectURL(file);

    probe.onloadedmetadata = () => {
      URL.revokeObjectURL(objectUrl);
      if (probe.duration > MAX_VIDEO_CLIP_SECONDS) {
        resolve({
          ok: false,
          message: `That clip is ~${Math.round(
            probe.duration
          )}s — please keep clips to about 15 seconds, or paste a link instead.`,
        });
      } else {
        resolve({ ok: true });
      }
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ ok: false, message: "Couldn't read that video file." });
    };
    probe.src = objectUrl;
  });
}

async function compressVideoClip(file) {
  if (!window.MediaRecorder || !HTMLVideoElement.prototype.captureStream) {
    return null;
  }
  const mimeType = pickSupportedVideoMimeType();
  if (!mimeType) return null;

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;

  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("Could not read video metadata"));
    });

    const scale = Math.min(1, TARGET_VIDEO_WIDTH / video.videoWidth);
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const canvasStream = canvas.captureStream(VIDEO_FPS);

    let audioTracks = [];
    let audioCtx = null;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const sourceNode = audioCtx.createMediaElementSource(video);
      const destNode = audioCtx.createMediaStreamDestination();
      sourceNode.connect(destNode);
      audioTracks = destNode.stream.getAudioTracks();
    } catch (err) {
      console.warn("No audio track captured for this clip:", err);
    }

    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: VIDEO_BITRATE,
      audioBitsPerSecond: AUDIO_BITRATE,
    });

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const recordingDone = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    let rafId;
    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, width, height);
      rafId = requestAnimationFrame(drawFrame);
    };

    const stopEverything = () => {
      cancelAnimationFrame(rafId);
      if (recorder.state !== "inactive") recorder.stop();
    };
    video.onended = stopEverything;
    const failsafeTimer = setTimeout(
      stopEverything,
      (video.duration + 2) * 1000
    );

    recorder.start();
    drawFrame();
    await video.play();

    await recordingDone;
    clearTimeout(failsafeTimer);
    audioCtx?.close();

    return { blob: new Blob(chunks, { type: mimeType }), mimeType };
  } catch (err) {
    console.error("Video compression error:", err);
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function pickSupportedVideoMimeType() {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  return (
    candidates.find((type) => MediaRecorder.isTypeSupported?.(type)) || null
  );
}

// ================= VIDEO LINK PARSING =================

function parseVideoLink(url) {
  if (!url) return null;
  let host = "";
  try {
    host = new URL(url).hostname.replace("www.", "");
  } catch {
    return { platform: "link", label: "Video link", url };
  }

  if (host.includes("youtube.com") || host.includes("youtu.be")) {
    return { platform: "youtube", label: "YouTube", url };
  }
  if (host.includes("tiktok.com")) {
    return { platform: "tiktok", label: "TikTok", url };
  }
  if (host.includes("instagram.com")) {
    return { platform: "instagram", label: "Instagram", url };
  }
  if (host.includes("drive.google.com")) {
    return { platform: "drive", label: "Google Drive", url };
  }
  return { platform: "link", label: "Video link", url };
}

function getYoutubeEmbedUrl(url) {
  try {
    const u = new URL(url);
    let videoId = u.searchParams.get("v");
    if (!videoId && u.hostname.includes("youtu.be")) {
      videoId = u.pathname.slice(1);
    }
    return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
  } catch {
    return null;
  }
}

// ================= FORM SUBMISSION =================

entryForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideMessages();

  const author = fieldAuthor.value.trim();
  if (!author) {
    showError("Please add a name or social handle.");
    return;
  }

  const pageBlocks = getPageBlocks();
  const pagesData = [];

  for (let i = 0; i < pageBlocks.length; i += 1) {
    const pageEl = pageBlocks[i];
    const chapters = Array.from(
      pageEl.querySelectorAll('.chapter-checkboxes input[type="checkbox"]:checked')
    ).map((cb) => cb.value);

    if (chapters.length === 0) {
      showError(`Page ${i + 1}: pick at least one category.`);
      return;
    }

    pagesData.push({
      pageEl,
      chapters,
      momentTag: pageEl.querySelector(".field-momentTag").value.trim(),
      story: pageEl.querySelector(".field-story").value.trim(),
      videoUrl: pageEl.querySelector(".field-videoUrl").value.trim(),
      photoFiles: pagePhotoFiles.get(pageEl) || [],
      videoFile: pageVideoFiles.get(pageEl) || null,
    });
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Submitting…";

  try {
    if (DEMO_MODE) {
      const now = Date.now();
      for (const page of pagesData) {
        const photoUrls = page.photoFiles.map((f) => URL.createObjectURL(f));
        const videoClipUrl = page.videoFile ? URL.createObjectURL(page.videoFile.blob) : null;

        allEntries.unshift({
          id: `sim-${crypto.randomUUID().slice(0, 8)}`,
          createdAt: { toMillis: () => now },
          author,
          chapters: page.chapters,
          momentTag: page.momentTag,
          story: page.story,
          photoUrls,
          videoUrl: page.videoUrl || null,
          videoClipUrl,
          approved: true,
        });
      }
      entriesStatus.textContent = "";
      renderEntries();
      showSuccess();
      resetForm();
      setTimeout(closeModal, 1200);
      return;
    }

    const submissionId = crypto.randomUUID();

    for (const page of pagesData) {
      const entryRef = doc(collection(db, ENTRIES_COLLECTION));
      const entryId = entryRef.id;

      const photoUrls = await uploadCompressedPhotos(entryId, page.photoFiles);
      const videoClipUrl = page.videoFile
        ? await uploadVideoClip(entryId, page.videoFile)
        : null;

      const entryData = {
        createdAt: serverTimestamp(),
        author,
        chapters: page.chapters,
        momentTag: page.momentTag,
        story: page.story,
        photoUrls,
        videoUrl: page.videoUrl || null,
        videoClipUrl,
        approved: false,
        submissionId,
      };

      await setDoc(entryRef, entryData);
    }

    showSuccess();
    resetForm();
    setTimeout(closeModal, 1500);
  } catch (err) {
    console.error(err);
    showError("Something went wrong submitting your entry. Please try again.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Submit entry";
  }
});

async function uploadCompressedPhotos(entryId, files) {
  const urls = [];
  for (let i = 0; i < files.length; i += 1) {
    const compressedBlob = await compressImageToWebp(files[i]);
    const filename = `${i}-${Date.now()}.webp`;
    const fileRef = storageRef(storage, `entries/${entryId}/${filename}`);
    await uploadBytes(fileRef, compressedBlob, { contentType: "image/webp" });
    urls.push(await getDownloadURL(fileRef));
  }
  return urls;
}

async function uploadVideoClip(entryId, videoObj) {
  const ext = extensionForMimeType(videoObj.mimeType);
  const fileRef = storageRef(storage, `entries/${entryId}/clip-${Date.now()}.${ext}`);
  await uploadBytes(fileRef, videoObj.blob, { contentType: videoObj.mimeType });
  return getDownloadURL(fileRef);
}

function extensionForMimeType(mimeType) {
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("mp4")) return "mp4";
  return "mp4";
}

function resetForm() {
  entryForm.reset();
  pagesContainer.innerHTML = "";
  addPageBlock();
}

function showError(msg) {
  formError.textContent = msg;
  formError.hidden = false;
}
function showSuccess() {
  formSuccess.hidden = false;
}
function hideMessages() {
  formError.hidden = true;
  formSuccess.hidden = true;
}

// ================= LOAD APPROVED ENTRIES (SIMULATION OR FIRESTORE) =================

if (DEMO_MODE) {
  allEntries = [...SAMPLE_ENTRIES];
  entriesStatus.textContent = "";
  renderEntries();
} else {
  const entriesQuery = query(
    collection(db, ENTRIES_COLLECTION),
    where("approved", "==", true)
  );

  onSnapshot(
    entriesQuery,
    (snapshot) => {
      allEntries = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      entriesStatus.textContent = allEntries.length
        ? ""
        : "No entries yet — be the first to add one!";
      renderEntries();
    },
    (err) => {
      console.error(err);
      entriesStatus.textContent =
        "Couldn't load entries. Check your Firebase config in app.js.";
    }
  );
}

// ================= TEMPLATE SELECTION + RENDERING =================

function classifyMedia(entry) {
  const hasPhotos = (entry.photoUrls || []).length > 0;
  const hasVideo = Boolean(entry.videoUrl) || Boolean(entry.videoClipUrl);
  if (!hasPhotos && !hasVideo) return "note";
  if (hasVideo && !hasPhotos) return "video";
  return "photo";
}

function pickTemplate(entry) {
  const photoCount = (entry.photoUrls || []).length;
  const hasVideo = Boolean(entry.videoUrl) || Boolean(entry.videoClipUrl);
  const story = entry.story || "";

  if (photoCount === 0 && !hasVideo) return "note";
  if (story.length > 250 && (photoCount > 0 || hasVideo)) return "editorial";
  if (photoCount > 1 || (photoCount >= 1 && hasVideo)) return "collage";
  if (photoCount === 1) return "polaroid";
  return "note";
}

function rotationForId(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const normalized = Math.abs(hash % 400) / 100;
  return (normalized - 2).toFixed(2);
}

function passesNonChapterFilter(entry) {
  if (currentFilter.startsWith("media:")) {
    return classifyMedia(entry) === currentFilter.split(":")[1];
  }
  return true;
}

function renderEntries() {
  const sorted = [...allEntries].sort((a, b) => {
    const aTime = a.createdAt?.toMillis?.() ?? 0;
    const bTime = b.createdAt?.toMillis?.() ?? 0;
    return currentSort === "newest" ? bTime - aTime : aTime - bTime;
  });

  const filterChapter = currentFilter.startsWith("chapter:")
    ? currentFilter.split(":")[1]
    : null;

  CHAPTER_KEYS.forEach((chapterKey) => {
    const grid = grids[chapterKey];
    if (!grid) return;
    grid.innerHTML = "";

    if (filterChapter && filterChapter !== chapterKey) {
      if (chapterBlocks[chapterKey]) {
        chapterBlocks[chapterKey].classList.add("is-hidden-by-filter");
      }
      return;
    }

    const chapterEntries = sorted.filter(
      (entry) =>
        (entry.chapters || []).includes(chapterKey) &&
        passesNonChapterFilter(entry)
    );

    chapterEntries.forEach((entry) => grid.appendChild(buildEntryCard(entry)));

    if (chapterBlocks[chapterKey]) {
      chapterBlocks[chapterKey].classList.toggle(
        "is-hidden-by-filter",
        chapterEntries.length === 0
      );
    }
  });
}

function buildEntryCard(entry) {
  const template = pickTemplate(entry);
  const rotation = rotationForId(entry.id);

  const card = document.createElement("article");
  card.className = `entry-card entry-card--${template}`;
  card.style.transform = `rotate(${rotation}deg)`;

  const meta = document.createElement("div");
  meta.className = "entry-meta";
  meta.innerHTML = `<span class="entry-author"></span><span class="entry-date"></span>`;
  meta.querySelector(".entry-author").textContent = entry.author || "Anonymous";
  meta.querySelector(".entry-date").textContent = formatDate(entry.createdAt);
  card.appendChild(meta);

  if ((entry.chapters || []).length > 1) {
    const chipRow = document.createElement("div");
    chipRow.className = "entry-chip-row";
    entry.chapters.forEach((key) => {
      const label = CHAPTERS.find((c) => c.key === key)?.label || key;
      const chip = document.createElement("span");
      chip.className = "entry-chip";
      chip.textContent = label;
      chipRow.appendChild(chip);
    });
    card.appendChild(chipRow);
  }

  if (entry.momentTag) {
    const tag = document.createElement("div");
    tag.className = "entry-tag";
    tag.textContent = `# ${entry.momentTag}`;
    card.appendChild(tag);
  }

  if (entry.story) {
    const story = document.createElement("p");
    story.className = "entry-story";
    story.textContent = entry.story;
    card.appendChild(story);
  }

  if ((entry.photoUrls || []).length > 0) {
    const photosWrap = document.createElement("div");
    photosWrap.className = "entry-photos";
    entry.photoUrls.forEach((url) => {
      const img = document.createElement("img");
      img.src = url;
      img.loading = "lazy";
      img.alt = `Photo shared by ${entry.author || "a fan"}`;
      photosWrap.appendChild(img);
    });
    card.appendChild(photosWrap);
  }

  if (entry.videoClipUrl) {
    card.appendChild(buildUploadedVideoCard(entry.videoClipUrl));
  } else if (entry.videoUrl) {
    card.appendChild(buildLinkedVideoCard(entry.videoUrl));
  }

  return card;
}

function buildUploadedVideoCard(videoClipUrl) {
  const wrap = document.createElement("div");
  wrap.className = "entry-video-card";
  const video = document.createElement("video");
  video.src = videoClipUrl;
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  wrap.appendChild(video);
  return wrap;
}

function buildLinkedVideoCard(videoUrl) {
  const parsed = parseVideoLink(videoUrl);
  const wrap = document.createElement("div");
  wrap.className = "entry-video-card";

  if (parsed.platform === "youtube") {
    const embedUrl = getYoutubeEmbedUrl(parsed.url);
    if (embedUrl) {
      wrap.innerHTML = `<iframe width="100%" height="200" src="${embedUrl}" title="YouTube video" frameborder="0" allowfullscreen loading="lazy"></iframe>`;
      return wrap;
    }
  }

  const link = document.createElement("a");
  link.href = parsed.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = `▶ Watch on ${parsed.label}`;
  wrap.appendChild(link);
  return wrap;
}

function formatDate(ts) {
  const millis = ts?.toMillis?.();
  if (!millis) return "";
  return new Date(millis).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
