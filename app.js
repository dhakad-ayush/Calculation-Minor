(() => {
  "use strict";

  const form = document.getElementById("calculationForm");
  const inputPage = document.getElementById("inputPage");
  const resultPage = document.getElementById("resultPage");
  const errorBox = document.getElementById("formError");
  const endInput = document.getElementById("endd");
  let latestCalculation = null;

  const todayLocalISO = () => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };

  // Java Integer narrowing conversion from double: truncate toward zero,
  // with Java's saturation behaviour at the int boundaries.
  function javaDoubleToInt(value) {
    if (Number.isNaN(value)) return 0;
    if (value >= 2147483647) return 2147483647;
    if (value <= -2147483648) return -2147483648;
    return Math.trunc(value);
  }

  // Java int addition/multiplication wrap as signed 32-bit integers.
  const javaInt = value => value | 0;
  const javaAdd = (a, b) => javaInt(a + b);
  const javaMultiply = (a, b) => javaInt(Math.imul(a, b));

  function parseISODate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return { year, month, day };
  }

  function compareDates(a, b) {
    if (a.year !== b.year) return a.year < b.year ? -1 : 1;
    if (a.month !== b.month) return a.month < b.month ? -1 : 1;
    if (a.day !== b.day) return a.day < b.day ? -1 : 1;
    return 0;
  }

  function isLeapYear(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }

  function daysInMonth(year, month) {
    return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }

  function plusMonthsJava(date, monthsToAdd) {
    const proleptic = date.year * 12 + (date.month - 1) + monthsToAdd;
    const year = Math.floor(proleptic / 12);
    const month = ((proleptic % 12) + 12) % 12 + 1;
    return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
  }

  function epochDay(date) {
    // Proleptic Gregorian date to epoch day, mirroring LocalDate's calendar.
    let y = date.year;
    const m = date.month;
    const d = date.day;
    y -= m <= 2 ? 1 : 0;
    const era = Math.floor(y / 400);
    const yoe = y - era * 400;
    const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  }

  // Equivalent to Period.between(start, end): whole calendar months first,
  // then the remaining signed day count.
  function javaPeriodBetween(start, end) {
    // LocalDate.until/Period.between packs each proleptic month and day-of-month
    // into a 32-day unit, then uses Java's truncating integer division.
    const startPacked = (start.year * 12 + (start.month - 1)) * 32 + start.day;
    const endPacked = (end.year * 12 + (end.month - 1)) * 32 + end.day;
    const totalMonths = Math.trunc((endPacked - startPacked) / 32);
    const candidate = plusMonthsJava(start, totalMonths);
    const days = epochDay(end) - epochDay(candidate);
    const years = Math.trunc(totalMonths / 12);
    const months = totalMonths - years * 12;
    return { years, months, days };
  }

  function calculateExactlyLikeJava({ amount, start, end, rate, type }) {
    const period = javaPeriodBetween(start, end);
    const year = period.years;
    const month = period.months;
    const days = period.days;
    let sum = amount;

    if (type === "compound") {
      for (let i = 0; i < year; i++) {
        const yearlyInterest = javaDoubleToInt(sum * 12 * rate / 100);
        sum = javaAdd(yearlyInterest, sum);
      }
      const formonth = javaDoubleToInt(sum * rate / 100);
      sum = javaAdd(sum, javaMultiply(formonth, month));
      const forday = Math.trunc(formonth / 30);
      sum = javaAdd(sum, javaMultiply(forday, days));
    } else if (type === "simple") {
      const formonth = javaDoubleToInt(sum * rate / 100);
      const temp = javaAdd(javaMultiply(year, 12), month);
      sum = javaDoubleToInt((sum * temp * rate / 100) + sum);
      const forday = Math.trunc(formonth / 30);
      sum = javaAdd(sum, javaMultiply(forday, days));
    }

    return { year, month, days, sum, interest: javaAdd(sum, -amount) };
  }

  const money = value => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
  const dateDisplay = iso => {
    const d = parseISODate(iso);
    return `${String(d.day).padStart(2,"0")}-${String(d.month).padStart(2,"0")}-${d.year}`;
  };

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove("d-none");
  }
  function clearError() {
    errorBox.textContent = "";
    errorBox.classList.add("d-none");
  }

  function renderResult(data) {
    const { name, amount, startText, endText, rate, type, result } = data;
    document.getElementById("customerNameResult").classList.toggle("d-none", !name);
    if (name) document.getElementById("nameOutput").textContent = name;

    document.getElementById("amountOutput").textContent = money(amount);
    document.getElementById("rateOutput").textContent = `${rate}%`;
    document.getElementById("startOutput").textContent = dateDisplay(startText);
    document.getElementById("endOutput").textContent = dateDisplay(endText);
    document.getElementById("yearsOutput").textContent = result.year;
    document.getElementById("monthsOutput").textContent = result.month;
    document.getElementById("daysOutput").textContent = result.days;
    document.getElementById("typeOutput").textContent = type === "compound" ? "चक्रवृद्धि" : "साधारण";
    document.getElementById("principalOutput").textContent = money(amount);
    document.getElementById("interestOutput").textContent = money(result.interest);
    document.getElementById("totalOutput").textContent = money(result.sum);
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    clearError();

    const name = document.getElementById("customerName").value.trim();
    const amountText = document.getElementById("amount").value.trim();
    const startText = document.getElementById("startd").value;
    const endText = endInput.value;
    const rateText = document.getElementById("interest").value.trim();
    const type = document.getElementById("type").value;

    if (!amountText || !startText || !endText || !rateText) {
      showError("कृपया सभी आवश्यक जानकारी भरें।");
      return;
    }
    if (!/^-?\d+$/.test(amountText)) {
      showError("कृपया राशि पूर्णांक में दर्ज करें।");
      return;
    }
    const amount = Number(amountText);
    if (!Number.isSafeInteger(amount) || amount < -2147483648 || amount > 2147483647) {
      showError("राशि Java की पूर्णांक सीमा के भीतर दर्ज करें।");
      return;
    }
    const rate = Number(rateText);
    if (!Number.isFinite(rate)) {
      showError("कृपया ब्याज दर सही दर्ज करें।");
      return;
    }
    if (type !== "compound" && type !== "simple") {
      showError("कृपया ब्याज का प्रकार चुनें।");
      return;
    }

    const start = parseISODate(startText);
    const end = parseISODate(endText);
    const result = calculateExactlyLikeJava({ amount, start, end, rate, type });
    latestCalculation = { name, amount, startText, endText, rate, type, result };

    renderResult(latestCalculation);
    inputPage.classList.add("d-none");
    resultPage.classList.remove("d-none");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("backButton").addEventListener("click", () => {
    resultPage.classList.add("d-none");
    inputPage.classList.remove("d-none");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("downloadPdf").addEventListener("click", async () => {
    if (!latestCalculation) return;
    if (typeof html2pdf === "undefined") {
      alert("PDF सुविधा लोड नहीं हो सकी। कृपया इंटरनेट कनेक्शन जाँचकर पुनः प्रयास करें।");
      return;
    }
    const data = latestCalculation;
    const quotation = document.createElement("div");
    quotation.className = "pdf-quotation";
    quotation.innerHTML = `
      <div class="pdf-head">
        <div class="pdf-seal">श्री</div>
        <h1>॥ हमारे सेठ श्री सांवलिया सेठ ॥</h1>
        <h2>ब्याज गणना कोटेशन</h2>
        <p>INTEREST CALCULATION QUOTATION</p>
      </div>
      <div class="pdf-date"><span>कोटेशन दिनांक</span><strong>${escapeHtml(dateDisplay(todayLocalISO()))}</strong></div>
      ${data.name ? `<div class="pdf-customer"><span>ग्राहक का नाम</span><strong>${escapeHtml(data.name)}</strong></div>` : ""}
      <h3>01. राशि एवं दिनांक विवरण</h3>
      <table><tbody>
        <tr><td>मूल राशि</td><td>${money(data.amount)}</td></tr>
        <tr><td>प्रारंभ तिथि</td><td>${dateDisplay(data.startText)}</td></tr>
        <tr><td>समाप्ति तिथि</td><td>${dateDisplay(data.endText)}</td></tr>
      </tbody></table>
      <h3>02. कुल समय विवरण</h3>
      <table><tbody>
        <tr><td>वर्ष</td><td>${data.result.year}</td></tr>
        <tr><td>महीने</td><td>${data.result.month}</td></tr>
        <tr><td>दिन</td><td>${data.result.days}</td></tr>
      </tbody></table>
      <h3>03. ब्याज विवरण</h3>
      <table><tbody>
        <tr><td>ब्याज का प्रकार</td><td>${data.type === "compound" ? "चक्रवृद्धि" : "साधारण"}</td></tr>
        <tr><td>ब्याज दर</td><td>${escapeHtml(String(data.rate))}%</td></tr>
        <tr><td>मूल राशि</td><td>${money(data.amount)}</td></tr>
        <tr><td>कुल ब्याज</td><td>${money(data.result.interest)}</td></tr>
      </tbody></table>
      <div class="pdf-total"><span>कुल देय राशि</span><strong>${money(data.result.sum)}</strong><small>॥ श्री सांवलिया सेठ की कृपा बनी रहे ॥</small></div>
      <div class="pdf-thanks">धन्यवाद!<br><span>॥ श्री सांवलिया सेठ की जय ॥</span></div>
    `;
    document.body.appendChild(quotation);
    try {
      await document.fonts.ready;
      const safeName = data.name ? data.name.replace(/[^\p{L}\p{N}-]+/gu, "_").slice(0, 30) : "quotation";
      await html2pdf().set({
        margin: [10, 10, 10, 10],
        filename: `byaj-koteshan-${safeName}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["avoid-all", "css", "legacy"] }
      }).from(quotation).save();
    } finally {
      quotation.remove();
    }
  });

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  endInput.value = todayLocalISO();
  document.getElementById("footerYear").textContent = new Date().getFullYear();
})();
