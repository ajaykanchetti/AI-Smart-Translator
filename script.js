// AI Smart Translator Engine

let recognition = null;
let isListening = false;

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
    // Load saved theme
    const savedTheme = localStorage.getItem("translator_theme");
    if (savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
        document.body.classList.add("dark");
    }

    // Load history
    renderHistory();

    // Event listener for Enter key (Ctrl/Cmd + Enter to translate)
    document.getElementById("inputText").addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            translateText();
        }
    });

    handleInput();
});

// Theme Switcher
function toggleTheme() {
    document.body.classList.toggle("dark");
    const isDark = document.body.classList.contains("dark");
    localStorage.setItem("translator_theme", isDark ? "dark" : "light");
    showToast(isDark ? "Dark theme enabled" : "Light theme enabled");
}

// Character and Word Counter
function handleInput() {
    const text = document.getElementById("inputText").value;
    const charCount = text.length;
    document.getElementById("charCount").innerText = `${charCount} / 2000`;

    // Hide detection badge if text is cleared
    if (!text.trim()) {
        hideDetectedBadge();
    }
}

// Clear Input Text
function clearInput() {
    document.getElementById("inputText").value = "";
    document.getElementById("outputText").value = "";
    hideDetectedBadge();
    handleInput();
    document.getElementById("inputText").focus();
}

// Swap Languages
function swapLanguages() {
    const fromSelect = document.getElementById("fromLang");
    const toSelect = document.getElementById("toLang");

    // Don't swap if from is auto-detect or Romanized specific options
    if (fromSelect.value === "auto" || fromSelect.value.endsWith("-roman")) {
        showToast("Select a specific script language to swap");
        return;
    }

    const temp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = temp;

    // Swap text if output exists
    const inputVal = document.getElementById("inputText").value;
    const outputVal = document.getElementById("outputText").value;

    if (outputVal && outputVal !== "Translating...") {
        document.getElementById("inputText").value = outputVal;
        document.getElementById("outputText").value = inputVal;
        handleInput();
        translateText();
    }
}

function onLanguageChange() {
    hideDetectedBadge();
}

// Apply Sample Phrase Chips
function applySample(text, from, to) {
    document.getElementById("inputText").value = text;
    document.getElementById("fromLang").value = from;
    document.getElementById("toLang").value = to;
    handleInput();
    translateText();
}

// Helper: Fetch Transliteration from Google Input Tools
async function fetchTransliteration(text, itcCode) {
    try {
        const url = `https://inputtools.google.com/request?text=${encodeURIComponent(text)}&itc=${itcCode}&num=1`;
        const res = await fetch(url);
        const data = await res.json();
        if (data[0] === "SUCCESS" && data[1] && data[1][0] && data[1][0][1] && data[1][0][1][0]) {
            return data[1][0][1][0];
        }
    } catch (e) {
        console.warn("Transliteration fetch error:", e);
    }
    return null;
}

// Helper: Fetch Translation from Google Translate API
async function fetchTranslation(text, sl, tl) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data && data[0]) {
        return data[0].map(item => item[0]).join("");
    }
    return null;
}

// MAIN TRANSLATE FUNCTION
async function translateText() {
    const text = document.getElementById("inputText").value.trim();
    const fromLang = document.getElementById("fromLang").value;
    const toLang = document.getElementById("toLang").value;

    if (!text) {
        showToast("Please enter text to translate");
        return;
    }

    showSpinner(true);
    document.getElementById("outputText").value = "";
    hideDetectedBadge();

    try {
        let finalTranslation = "";
        let detectedLanguageInfo = null;
        let transliteratedNativeScript = null;

        const isLatinScript = /^[a-zA-Z0-9\s.,?!'"-]+$/.test(text);

        // Case 1: Explicit Romanized Telugu (Telglish)
        if (fromLang === "te-roman") {
            transliteratedNativeScript = await fetchTransliteration(text, "te-t-i0-und");
            if (transliteratedNativeScript) {
                finalTranslation = await fetchTranslation(transliteratedNativeScript, "te", toLang);
                showDetectedBadge(`Telugu (Romanized) ➔ ${transliteratedNativeScript}`);
                detectedLanguageInfo = "Romanized Telugu";
            }
        } 
        // Case 2: Explicit Romanized Hindi (Hinglish)
        else if (fromLang === "hi-roman") {
            transliteratedNativeScript = await fetchTransliteration(text, "hi-t-i0-und");
            if (transliteratedNativeScript) {
                finalTranslation = await fetchTranslation(transliteratedNativeScript, "hi", toLang);
                showDetectedBadge(`Hindi (Romanized) ➔ ${transliteratedNativeScript}`);
                detectedLanguageInfo = "Romanized Hindi";
            }
        }
        // Case 3: Explicit Romanized Tamil (Tanglish)
        else if (fromLang === "ta-roman") {
            transliteratedNativeScript = await fetchTransliteration(text, "ta-t-i0-und");
            if (transliteratedNativeScript) {
                finalTranslation = await fetchTranslation(transliteratedNativeScript, "ta", toLang);
                showDetectedBadge(`Tamil (Romanized) ➔ ${transliteratedNativeScript}`);
                detectedLanguageInfo = "Romanized Tamil";
            }
        }
        // Case 4: Smart Auto Detect Mode
        else if (fromLang === "auto") {
            // First, run default Auto Detect translation
            const standardTranslation = await fetchTranslation(text, "auto", toLang);

            // If input is Latin script and target is English or auto, check if it's Romanized Telugu / Indian text
            if (isLatinScript) {
                // Try Telugu transliteration
                const teTransliterated = await fetchTransliteration(text, "te-t-i0-und");
                if (teTransliterated && teTransliterated !== text) {
                    const teTranslation = await fetchTranslation(teTransliterated, "te", toLang);
                    
                    // Check if standard translation just returned the same untranslated input or nonsense,
                    // whereas Romanized Telugu translation yields meaningful result
                    const stdClean = (standardTranslation || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
                    const origClean = text.toLowerCase().replace(/[^a-z0-9]/g, "");

                    if (stdClean === origClean || (teTranslation && teTranslation.toLowerCase() !== stdClean)) {
                        // Validate if teTranslation is substantially better or if std was untranslated
                        if (stdClean === origClean || (teTranslation && teTranslation.length > 0)) {
                            finalTranslation = teTranslation;
                            showDetectedBadge(`Auto Detected: Romanized Telugu ➔ ${teTransliterated}`);
                            detectedLanguageInfo = "Auto (Romanized Telugu)";
                        }
                    }
                }
            }

            if (!finalTranslation) {
                finalTranslation = standardTranslation;
                detectedLanguageInfo = "Auto Detected";
            }
        }
        // Case 5: Direct Script Languages (te, hi, en, fr, etc.)
        else {
            finalTranslation = await fetchTranslation(text, fromLang, toLang);
        }

        if (finalTranslation) {
            document.getElementById("outputText").value = finalTranslation;
            saveToHistory(text, finalTranslation, fromLang, toLang, detectedLanguageInfo);
        } else {
            document.getElementById("outputText").value = "Could not translate. Please try again.";
        }
    } catch (error) {
        console.error("Translation Error:", error);
        document.getElementById("outputText").value = "Translation failed. Check your internet connection.";
    } finally {
        showSpinner(false);
    }
}

// UI Badges & Spinner
function showDetectedBadge(message) {
    const badge = document.getElementById("detectedBadge");
    const textSpan = document.getElementById("detectedText");
    textSpan.innerText = message;
    badge.classList.remove("hidden");
}

function hideDetectedBadge() {
    const badge = document.getElementById("detectedBadge");
    badge.classList.add("hidden");
}

function showSpinner(show) {
    const spinner = document.getElementById("loadingSpinner");
    if (show) spinner.classList.remove("hidden");
    else spinner.classList.add("hidden");
}

// SPEECH RECOGNITION (Voice Input)
function toggleVoiceInput() {
    const micBtn = document.getElementById("micBtn");

    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        showToast("Speech recognition is not supported in your browser");
        return;
    }

    if (isListening) {
        if (recognition) recognition.stop();
        isListening = false;
        micBtn.classList.remove("active");
        showToast("Voice input stopped");
        return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;

    const fromLang = document.getElementById("fromLang").value;
    // Map language selection to locale
    const localeMap = {
        "en": "en-US",
        "te": "te-IN",
        "te-roman": "te-IN",
        "hi": "hi-IN",
        "hi-roman": "hi-IN",
        "ta": "ta-IN",
        "ta-roman": "ta-IN",
        "es": "es-ES",
        "fr": "fr-FR",
        "de": "de-DE",
        "ja": "ja-JP",
        "ar": "ar-SA"
    };

    recognition.lang = localeMap[fromLang] || "en-US";

    recognition.onstart = () => {
        isListening = true;
        micBtn.classList.add("active");
        showToast("Listening... Speak now");
    };

    recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        document.getElementById("inputText").value = transcript;
        handleInput();
        translateText();
    };

    recognition.onerror = (event) => {
        console.error("Speech Recognition Error:", event.error);
        showToast("Speech recognition error: " + event.error);
        micBtn.classList.remove("active");
        isListening = false;
    };

    recognition.onend = () => {
        micBtn.classList.remove("active");
        isListening = false;
    };

    recognition.start();
}

// TEXT TO SPEECH (Voice Output)
function speakInputText() {
    const text = document.getElementById("inputText").value;
    const lang = document.getElementById("fromLang").value;
    speakText(text, lang);
}

function speakOutputText() {
    const text = document.getElementById("outputText").value;
    const lang = document.getElementById("toLang").value;
    speakText(text, lang);
}

function speakText(text, lang) {
    if (!text || text === "Translating...") {
        showToast("Nothing to read aloud");
        return;
    }

    if (!('speechSynthesis' in window)) {
        showToast("Text to speech is not supported in your browser");
        return;
    }

    window.speechSynthesis.cancel(); // Stop any ongoing speech
    const utterance = new SpeechSynthesisUtterance(text);

    const langCodeMap = {
        "en": "en-US",
        "te": "te-IN",
        "te-roman": "te-IN",
        "hi": "hi-IN",
        "hi-roman": "hi-IN",
        "ta": "ta-IN",
        "ta-roman": "ta-IN",
        "es": "es-ES",
        "fr": "fr-FR",
        "de": "de-DE",
        "ja": "ja-JP",
        "ar": "ar-SA"
    };

    utterance.lang = langCodeMap[lang] || lang || "en-US";
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
}

// COPY TO CLIPBOARD
function copyOutput() {
    const text = document.getElementById("outputText").value;
    if (!text || text === "Translating...") {
        showToast("No translation to copy");
        return;
    }

    navigator.clipboard.writeText(text).then(() => {
        showToast("Copied to clipboard! 📋");
    }).catch(() => {
        showToast("Failed to copy");
    });
}

// SHARE TRANSLATION
function shareTranslation() {
    const text = document.getElementById("outputText").value;
    const input = document.getElementById("inputText").value;

    if (!text) {
        showToast("No translation to share");
        return;
    }

    if (navigator.share) {
        navigator.share({
            title: 'AI Translation',
            text: `${input} ➔ ${text}`
        }).catch(() => {});
    } else {
        copyOutput();
    }
}

// TRANSLATION HISTORY
function saveToHistory(input, output, from, to, detectedInfo) {
    let history = JSON.parse(localStorage.getItem("translator_history") || "[]");

    // Remove duplicates if same input exists
    history = history.filter(item => item.input.toLowerCase() !== input.toLowerCase());

    const newItem = {
        input,
        output,
        from: detectedInfo || from,
        to,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    history.unshift(newItem); // Add to start
    if (history.length > 10) history.pop(); // Keep top 10

    localStorage.setItem("translator_history", JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    const historyList = document.getElementById("historyList");
    const history = JSON.parse(localStorage.getItem("translator_history") || "[]");

    if (history.length === 0) {
        historyList.innerHTML = `<p class="empty-history">No recent translations yet.</p>`;
        return;
    }

    historyList.innerHTML = history.map((item, index) => `
        <div class="history-item" onclick="loadHistoryItem(${index})">
            <div class="history-content">
                <span class="history-meta">${item.from.toUpperCase()} ➔ ${item.to.toUpperCase()} • ${item.timestamp}</span>
                <span class="history-text">${escapeHtml(item.input)}</span>
                <span class="history-result">➔ ${escapeHtml(item.output)}</span>
            </div>
        </div>
    `).join("");
}

function loadHistoryItem(index) {
    const history = JSON.parse(localStorage.getItem("translator_history") || "[]");
    if (history[index]) {
        const item = history[index];
        document.getElementById("inputText").value = item.input;
        document.getElementById("outputText").value = item.output;
        handleInput();
        showToast("Loaded from history");
    }
}

function clearHistory() {
    localStorage.removeItem("translator_history");
    renderHistory();
    showToast("History cleared");
}

function escapeHtml(str) {
    return str.replace(/[&<>"']/g, function(m) {
        return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[m];
    });
}

// TOAST SYSTEM
function showToast(message) {
    const toast = document.getElementById("toast");
    toast.innerText = message;
    toast.classList.remove("hidden");

    setTimeout(() => {
        toast.classList.add("hidden");
    }, 2800);
}
