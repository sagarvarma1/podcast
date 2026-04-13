const form = document.getElementById("brief-form");
const submitButton = document.getElementById("submit-btn");
const statusEl = document.getElementById("status");
const outputEl = document.getElementById("output");
const resultSection = document.getElementById("result-section");

const copyBtn = document.getElementById("copy-btn");
const pdfBtn = document.getElementById("pdf-btn");
const regenerateBtn = document.getElementById("regenerate-btn");

let latestBriefing = "";
let progressTimer = null;

function toggleResult(visible) {
  resultSection.classList.toggle("is-hidden", !visible);
}

function renderBriefing(markdown) {
  if (!markdown) {
    outputEl.textContent = "";
    return;
  }

  const hasMarkdownRenderer =
    typeof window.marked?.parse === "function" &&
    typeof window.DOMPurify?.sanitize === "function";

  if (!hasMarkdownRenderer) {
    outputEl.textContent = markdown;
    return;
  }

  const html = window.marked.parse(markdown, {
    gfm: true,
    breaks: false
  });
  outputEl.innerHTML = window.DOMPurify.sanitize(html);

  if (typeof window.renderMathInElement === "function") {
    window.renderMathInElement(outputEl, {
      throwOnError: false,
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true }
      ]
    });
  }
}

function setBusy(isBusy) {
  submitButton.disabled = isBusy;
  regenerateBtn.disabled = isBusy || !latestBriefing;
  submitButton.textContent = isBusy ? "Generating..." : "Generate Brief";
}

function setResult(text) {
  latestBriefing = text;
  renderBriefing(text);
  const hasText = Boolean(text && text.trim());
  copyBtn.disabled = !hasText;
  pdfBtn.disabled = !hasText;
  regenerateBtn.disabled = !hasText;
  toggleResult(hasText);
}

function stopProgress() {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
}

function startProgress() {
  const phases = [
    "Researching sources...",
    "Analyzing host and recent themes...",
    "Drafting briefing...",
    "Finalizing output..."
  ];
  let index = 0;
  statusEl.textContent = phases[index];

  progressTimer = setInterval(() => {
    index = Math.min(index + 1, phases.length - 1);
    statusEl.textContent = phases[index];
  }, 1700);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(true);
  setResult("");
  startProgress();

  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  try {
    const response = await fetch("/api/brief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.details || data?.error || "Unknown server error");
    }

    stopProgress();
    setResult(data.briefing);
    const stamp = new Date(data.createdAt).toLocaleString();
    statusEl.textContent = `Ready. Generated with ${data.model} at ${stamp}.`;
  } catch (error) {
    stopProgress();
    statusEl.textContent = `Failed: ${error.message}`;
  } finally {
    setBusy(false);
  }
});

copyBtn.addEventListener("click", async () => {
  if (!latestBriefing) {
    return;
  }

  try {
    await navigator.clipboard.writeText(latestBriefing);
    statusEl.textContent = "Copied.";
  } catch (_error) {
    statusEl.textContent = "Copy failed.";
  }
});

pdfBtn.addEventListener("click", async () => {
  if (!latestBriefing) {
    return;
  }

  if (typeof window.html2pdf !== "function") {
    statusEl.textContent = "PDF library unavailable. Refresh and try again.";
    return;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const exportContainer = document.createElement("div");
  exportContainer.className = "pdf-export";

  const exportContent = document.createElement("div");
  exportContent.className = "pdf-content";
  exportContent.innerHTML = outputEl.innerHTML;

  // Ensure link URLs are visible in the PDF for source verification.
  const anchors = exportContent.querySelectorAll("a[href]");
  anchors.forEach((anchor) => {
    const href = anchor.getAttribute("href");
    if (!href) {
      return;
    }
    const urlText = document.createElement("span");
    urlText.className = "pdf-link-url";
    urlText.textContent = ` (${href})`;
    anchor.insertAdjacentElement("afterend", urlText);
  });

  exportContainer.appendChild(exportContent);
  document.body.appendChild(exportContainer);

  const options = {
    margin: [0.4, 0.4, 0.4, 0.4],
    filename: `podcast-briefing-${timestamp}.pdf`,
    image: { type: "jpeg", quality: 0.97 },
    html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", scrollY: 0 },
    jsPDF: { unit: "in", format: "letter", orientation: "portrait" },
    pagebreak: { mode: ["css", "legacy"] }
  };

  const previous = statusEl.textContent;
  statusEl.textContent = "Preparing PDF...";
  try {
    await window.html2pdf().set(options).from(exportContainer).save();
    statusEl.textContent = "PDF downloaded.";
  } catch (_error) {
    statusEl.textContent = "PDF export failed.";
  } finally {
    document.body.removeChild(exportContainer);
    setTimeout(() => {
      if (
        statusEl.textContent === "PDF downloaded." ||
        statusEl.textContent === "PDF export failed."
      ) {
        statusEl.textContent = previous;
      }
    }, 1500);
  }
});

regenerateBtn.addEventListener("click", () => {
  if (submitButton.disabled) {
    return;
  }
  form.requestSubmit();
});
