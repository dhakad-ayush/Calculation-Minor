# श्री सांवलिया सेठ – Static Interest Calculator

## चलाने का तरीका
1. `index.html`, `style.css` और `app.js` को एक ही फ़ोल्डर में रखें।
2. `index.html` को ब्राउज़र में खोलें या इस फ़ोल्डर को किसी static hosting service पर अपलोड करें।
3. PDF डाउनलोड के लिए इंटरनेट कनेक्शन आवश्यक है, क्योंकि Bootstrap, Hindi web font और html2pdf.js CDN से लोड होते हैं।

## Calculation logic
यह Java `BackService.java` के दिए गए compound/simple calculation steps, `Period.between()`-style calendar duration, double-to-int truncation और Java int overflow behaviour को JavaScript में reproduce करता है। कोई standard interest formula substitute नहीं किया गया है।

## ध्यान दें
यह client-side static version है। डेटा सर्वर पर सेव नहीं होता। इसे production में इस्तेमाल करने से पहले अपने Java implementation के साथ कई test cases (खासकर leap years, negative/zero rates और reversed dates) की तुलना करें।
