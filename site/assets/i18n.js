// Sinhala and Tamil. Labels (tabs, headings, buttons, table headers, statuses, weather words) are translated wherever
// they appear, by matching whole text pieces against the table below, so live content is covered without changing
// each page. Safety messages are translated in full where they are written (tr()). Long technical explanations are
// translated via i18n-text.json templates. Dates follow the chosen language through window.LOC.
// Translations were written for this site and should be checked by native speakers; corrections are welcome.

export const LANGS = { en: "English", si: "සිංහල", ta: "தமிழ்" };
export const LANG = (() => { try { const l = localStorage.getItem("lw-lang"); return LANGS[l] ? l : "en"; } catch { return "en"; } })();
// Dates are written in English underneath and translated with the sentence around them (day and month names below),
// so sentences match their templates whatever the browser knows about Sinhala or Tamil dates.
window.LOC = "en-GB";
document.documentElement.lang = LANG === "en" ? "en" : LANG;

// English → [Sinhala, Tamil]
const D = {
  // day, month and province names (also used inside translated sentences)
  "Monday": ["සඳුදා", "திங்கள்"],
  "Tuesday": ["අඟහරුවාදා", "செவ்வாய்"],
  "Wednesday": ["බදාදා", "புதன்"],
  "Thursday": ["බ්‍රහස්පතින්දා", "வியாழன்"],
  "Friday": ["සිකුරාදා", "வெள்ளி"],
  "Saturday": ["සෙනසුරාදා", "சனி"],
  "Sunday": ["ඉරිදා", "ஞாயிறு"],
  "Mon": ["සඳු", "திங்."],
  "Tue": ["අඟ", "செவ்."],
  "Wed": ["බදා", "புத."],
  "Thu": ["බ්‍රහ", "வியா."],
  "Fri": ["සිකු", "வெள்."],
  "Sat": ["සෙන", "சனி"],
  "Sun": ["ඉරි", "ஞாயி."],
  "January": ["ජනවාරි", "ஜனவரி"],
  "February": ["පෙබරවාරි", "பிப்ரவரி"],
  "March": ["මාර්තු", "மார்ச்"],
  "April": ["අප්‍රේල්", "ஏப்ரல்"],
  "June": ["ජූනි", "ஜூன்"],
  "July": ["ජූලි", "ஜூலை"],
  "August": ["අගෝස්තු", "ஆகஸ்ட்"],
  "September": ["සැප්තැම්බර්", "செப்டம்பர்"],
  "October": ["ඔක්තෝබර්", "அக்டோபர்"],
  "November": ["නොවැම්බර්", "நவம்பர்"],
  "December": ["දෙසැම්බර්", "டிசம்பர்"],
  "Jan": ["ජන", "ஜன."],
  "Feb": ["පෙබ", "பிப்."],
  "Mar": ["මාර්", "மார்."],
  "Apr": ["අප්‍රේ", "ஏப்."],
  "Jun": ["ජූනි", "ஜூன்"],
  "Jul": ["ජූලි", "ஜூலை"],
  "Aug": ["අගෝ", "ஆக."],
  "Sep": ["සැප්", "செப்."],
  "Sept": ["සැප්", "செப்."],
  "Oct": ["ඔක්", "அக்."],
  "Nov": ["නොවැ", "நவ."],
  "Dec": ["දෙසැ", "டிச."],
  "Western Province": ["බස්නාහිර පළාත", "மேல் மாகாணம்"],
  "Central Province": ["මධ්‍යම පළාත", "மத்திய மாகாணம்"],
  "Southern Province": ["දකුණු පළාත", "தென் மாகாணம்"],
  "Northern Province": ["උතුරු පළාත", "வட மாகாணம்"],
  "Eastern Province": ["නැගෙනහිර පළාත", "கிழக்கு மாகாணம்"],
  "North Western Province": ["වයඹ පළාත", "வடமேல் மாகாணம்"],
  "North Central Province": ["උතුරු මැද පළාත", "வடமத்திய மாகாணம்"],
  "Uva Province": ["ඌව පළාත", "ஊவா மாகாணம்"],
  "Sabaragamuwa Province": ["සබරගමුව පළාත", "சப்ரகமுவ மாகாணம்"],
  // shell
  "Sri Lanka Weather Lab": ["ශ්‍රී ලංකා කාලගුණ විද්‍යාගාරය", "இலங்கை வானிலை ஆய்வகம்"],
  "experimental": ["පරීක්ෂණාත්මක", "சோதனை நிலை"],
  // tab names in Title Case (13 Dec); the sentence-case forms above stay for headings and text
  "Forecast Checker": ["අනාවැකි පරීක්ෂාව", "முன்னறிவிப்பு சரிபார்ப்பு"],
  "Live Sky": ["සජීවී අහස", "நேரடி வானம்"],
  "Rivers & Reservoirs": ["ගංගා සහ ජලාශ", "ஆறுகள் மற்றும் நீர்த்தேக்கங்கள்"],
  "Around the Island": ["දිවයින පුරා", "தீவு முழுவதும்"],
  "Earthquakes & Tsunami": ["භූමිකම්පා සහ සුනාමි", "நிலநடுக்கம் மற்றும் சுனாமி"],
  "Monsoon & Rainfall": ["මෝසම් සහ වර්ෂාපතනය", "பருவமழை மற்றும் மழைப்பொழிவு"],
  "Landslide Watch": ["නායයෑම් නිරීක්ෂණය", "நிலச்சரிவுக் கண்காணிப்பு"],
  "Heavy-Rain Risk": ["අධික වැසි අවදානම", "கனமழை அபாயம்"],
  "Forecast checker": ["අනාවැකි පරීක්ෂාව", "முன்னறிவிப்பு சரிபார்ப்பு"],
  "Weather": ["කාලගුණය", "வானிலை"],
  "Live sky": ["සජීවී අහස", "நேரடி வானம்"],
  "Rivers & reservoirs": ["ගංගා සහ ජලාශ", "ஆறுகள் மற்றும் நீர்த்தேக்கங்கள்"],
  "Around the island": ["දිවයින පුරා", "தீவு முழுவதும்"],
  "Earthquakes & tsunami": ["භූමිකම්පා සහ සුනාමි", "நிலநடுக்கம் மற்றும் சுனாமி"],
  "Monsoon & rainfall": ["මෝසම් සහ වර්ෂාපතනය", "பருவமழை மற்றும் மழைப்பொழிவு"],
  "Heavy-rain risk": ["අධික වැසි අවදානම", "கனமழை அபாயம்"],
  "Loading…": ["පූරණය වෙමින්…", "ஏற்றுகிறது…"], "Loading the test results…": ["පරීක්ෂණ ප්‍රතිඵල පූරණය වෙමින්…", "சோதனை முடிவுகள் ஏற்றப்படுகின்றன…"], "Loading imagery…": ["රූප පූරණය වෙමින්…", "படங்கள் ஏற்றப்படுகின்றன…"], "Loading": ["පූරණය වෙමින්", "ஏற்றுகிறது"],
  "How the forecasts are made and tested": ["අනාවැකි සාදන සහ පරීක්ෂා කරන ආකාරය", "முன்னறிவிப்புகள் உருவாக்கப்பட்டு சோதிக்கப்படும் முறை"],
  "Back to the forecast": ["අනාවැකියට ආපසු", "முன்னறிவிப்புக்குத் திரும்பு"], "Use my location": ["මගේ ස්ථානය භාවිත කරන්න", "எனது இருப்பிடத்தைப் பயன்படுத்து"],
  "How the forecasts are made and tested →": ["අනාවැකි සාදන සහ පරීක්ෂා කරන ආකාරය →", "முன்னறிவிப்புகள் உருவாக்கப்பட்டு சோதிக்கப்படும் முறை →"],
  "← Back to the forecast": ["← අනාවැකියට ආපසු", "← முன்னறிவிப்புக்குத் திரும்பு"],
  // forecast checker
  "Will it rain tomorrow?": ["හෙට වහීද?", "நாளை மழை பெய்யுமா?"],
  "Any rain": ["ඕනෑම වැස්සක්", "ஏதேனும் மழை"],
  "All districts": ["සියලු දිස්ත්‍රික්ක", "அனைத்து மாவட்டங்கள்"],
  "By chance": ["සම්භාවිතාව අනුව", "வாய்ப்பின்படி"],
  "By province": ["පළාත අනුව", "மாகாணப்படி"],
  "Live track record": ["සජීවී වාර්තාව", "நேரடிப் பதிவு"],
  "Backtest on unseen years": ["නොදුටු වසරවල පරීක්ෂාව", "பார்க்காத ஆண்டுகளில் சோதனை"],
  "Against professional forecasts": ["වෘත්තීය අනාවැකි සමඟ සැසඳීම", "தொழில்முறை முன்னறிவிப்புகளுடன் ஒப்பீடு"],
  "Checked against real rain": ["සැබෑ වැසි සමඟ පරීක්ෂා කළ", "உண்மையான மழையுடன் சரிபார்ப்பு"],
  "When it says 70%, does it rain 70% of the time?": ["70% යැයි කී විට, 70% ක් වාරවල වහිනවාද?", "70% என்று சொன்னால், 70% நேரம் மழை பெய்கிறதா?"],
  "The published forecast, in plain numbers": ["ප්‍රකාශිත අනාවැකිය, සරල අංකවලින්", "வெளியிடப்பட்ட முன்னறிவிப்பு, எளிய எண்களில்"],
  "When it said": ["එය කී විට", "அது சொன்னபோது"],
  "It rained": ["වැස්ස", "மழை பெய்தது"],
  "Gap": ["වෙනස", "இடைவெளி"],
  "Days": ["දින", "நாட்கள்"],
  "District": ["දිස්ත්‍රික්කය", "மாவட்டம்"],
  "Town": ["නගරය", "நகரம்"],
  "How much": ["කොපමණ", "எவ்வளவு"],
  "Elevation": ["උන්නතාංශය", "உயரம்"],
  "district point": ["දිස්ත්‍රික් ලක්ෂ්‍යය", "மாவட்டப் புள்ளி"],
  "Rain ≥ 1 mm": ["වැසි ≥ මි.මී. 1", "மழை ≥ 1 மி.மீ."], "Heavy ≥ 50 mm": ["තද වැසි ≥ මි.මී. 50", "கனமழை ≥ 50 மி.மீ."],
  "Chance ≥ 1 mm": ["සම්භාවිතාව ≥ මි.මී. 1", "வாய்ப்பு ≥ 1 மி.மீ."], "Chance ≥ 50 mm": ["සම්භාවිතාව ≥ මි.මී. 50", "வாய்ப்பு ≥ 50 மி.மீ."],
  "Chance": ["සම්භාවිතාව", "வாய்ப்பு"], "vs normal": ["සාමාන්‍යයට සාපේක්ෂව", "வழக்கத்துடன் ஒப்பிட"], "Rain today": ["අද වැසි", "இன்றைய மழை"],
  "Tested skill": ["පරීක්ෂිත කුසලතාව", "சோதித்த திறன்"], "Status": ["තත්ත්වය", "நிலை"], "Normal for date": ["දිනයට සාමාන්‍ය", "அந்நாளுக்கு வழக்கம்"],
  "× normal": ["× සාමාන්‍ය", "× வழக்கம்"], "Heavy days / yr": ["තද වැසි දින / වසර", "கனமழை நாட்கள் / ஆண்டு"],
  "Dry (under 1 mm)": ["වියළි (මි.මී. 1 ට අඩු)", "வறண்டது (1 மி.மீ.க்கும் குறைவு)"],
  "Landslide rain watch": ["නායයෑම් වැසි නිරීක්ෂණය", "நிலச்சரிவு மழைக் கண்காணிப்பு"],
  "Perfectly calibrated": ["පරිපූර්ණ ලෙස ක්‍රමාංකනය", "முழுமையாக அளவுதிருத்தப்பட்டது"],
  "Hybrid (published)": ["Hybrid (ප්‍රකාශිත)", "Hybrid (வெளியிடப்பட்டது)"],
  "ECMWF, calibrated": ["ECMWF, ක්‍රමාංකනය කළ", "ECMWF, அளவுதிருத்தப்பட்டது"],
  "Weather Lab alone": ["Weather Lab පමණක්", "Weather Lab மட்டும்"],
  "Forecast probability": ["අනාවැකි සම්භාවිතාව", "முன்னறிவிப்பு நிகழ்தகவு"],
  "Landslide watch": ["නායයෑම් නිරීක්ෂණය", "நிலச்சரிவுக் கண்காணிப்பு"],
  "Forecasts (mm)": ["අනාවැකි (මි.මී.)", "முன்னறிவிப்புகள் (மி.மீ.)"],
  "Highest": ["ඉහළම", "அதிகபட்சம்"], "Weather Lab: chance ≥ 50 mm": ["Weather Lab: ≥ මි.මී. 50 සම්භාවිතාව", "Weather Lab: ≥ 50 மி.மீ. வாய்ப்பு"],
  // weather tab
  "Place": ["ස්ථානය", "இடம்"],
  "📍 Use my location": ["📍 මගේ ස්ථානය භාවිත කරන්න", "📍 எனது இருப்பிடத்தைப் பயன்படுத்து"],
  "Rain and lightning by time of day": ["වේලාව අනුව වැසි සහ අකුණු", "நேரப்படி மழையும் மின்னலும்"],
  "Next 48 hours": ["ඉදිරි පැය 48", "அடுத்த 48 மணி நேரம்"],
  "Temperature (°C)": ["උෂ්ණත්වය (°C)", "வெப்பநிலை (°C)"],
  "Chance of rain (%)": ["වැසි සම්භාවිතාව (%)", "மழை வாய்ப்பு (%)"],
  "Air quality": ["වායු ගුණාත්මකභාවය", "காற்றின் தரம்"],
  "7-day forecast": ["දින 7 අනාවැකිය", "7 நாள் முன்னறிவிப்பு"],
  "Farming this week": ["මෙම සතියේ ගොවිතැන", "இந்த வார விவசாயம்"],
  "Health & activities": ["සෞඛ්‍යය සහ ක්‍රියාකාරකම්", "சுகாதாரம் மற்றும் செயல்பாடுகள்"],
  "Sea": ["මුහුද", "கடல்"],
  "Cyclone watch": ["සුළි කුණාටු නිරීක්ෂණය", "சூறாவளிக் கண்காணிப்பு"],
  "Sun & moon": ["හිරු සහ සඳ", "சூரியனும் சந்திரனும்"],
  "River levels": ["ගංගා ජල මට්ටම්", "ஆற்று நீர்மட்டம்"],
  "Today": ["අද", "இன்று"], "play over": ["ක්‍රීඩාව අවසන්", "ஆட்டம் முடிந்தது"], "rest of play": ["ඉතිරි ක්‍රීඩා කාලය", "மீதமுள்ள ஆட்டம்"], "Today counts only the hours of play still to come.": ["අද සඳහා ගණන් ගන්නේ තවම ඉදිරියේ ඇති ක්‍රීඩා පැය පමණි.", "இன்றைக்கு, இனி வரவிருக்கும் ஆட்ட மணிநேரங்கள் மட்டுமே கணக்கிடப்படுகின்றன."], "Tomorrow": ["හෙට", "நாளை"], "today": ["අද", "இன்று"], "tomorrow": ["හෙට", "நாளை"],
  "Night": ["රාත්‍රිය", "இரவு"], "Overnight": ["රාත්‍රිය පුරා", "இரவு முழுவதும்"], "Morning": ["උදෑසන", "காலை"], "Afternoon": ["දහවල්", "மதியம்"], "Evening": ["සවස", "மாலை"],
  "past": ["ගත වී ඇත", "கடந்தது"],
  "Lightning likely": ["අකුණු අවදානම ඉහළයි", "மின்னல் வாய்ப்பு அதிகம்"],
  "Lightning possible": ["අකුණු ඇති විය හැක", "மின்னல் வாய்ப்புண்டு"],
  "Humidity": ["ආර්ද්‍රතාව", "ஈரப்பதம்"], "Wind": ["සුළඟ", "காற்று"], "Cloud cover": ["වලාකුළු ආවරණය", "மேக மூட்டம்"],
  "UV index": ["UV දර්ශකය", "UV குறியீடு"],
  "Day": ["දිනය", "நாள்"], "Sky": ["අහස", "வானம்"], "High / low": ["ඉහළ / පහළ", "அதிகம் / குறைவு"],
  "Feels like": ["දැනෙන උෂ්ණත්වය", "உணரும் வெப்பம்"], "Chance of rain": ["වැසි සම්භාවිතාව", "மழை வாய்ப்பு"],
  "Rain": ["වැසි", "மழை"], "Max wind": ["උපරිම සුළඟ", "அதிகபட்சக் காற்று"],
  "Sunshine tomorrow": ["හෙට හිරු එළිය", "நாளை வெயில்"], "UV tomorrow": ["හෙට UV", "நாளை UV"],
  "Solar panels tomorrow": ["හෙට සූර්ය පැනල", "நாளை சூரியத் தகடுகள்"],
  "Sunrise": ["හිරු උදාව", "சூரிய உதயம்"], "Sunset": ["හිරු බැසීම", "சூரிய அஸ்தமனம்"], "Moon": ["සඳ", "சந்திரன்"],
  "Next full moon (Poya)": ["ඊළඟ පසළොස්වක (පෝය)", "அடுத்த பௌர்ணமி (போயா)"],
  "Harvesting and drying paddy": ["අස්වනු නෙළීම සහ වී වියළීම", "அறுவடையும் நெல் உலர்த்தலும்"],
  "Spraying": ["ඉසීම", "மருந்து தெளித்தல்"],
  "Heavy rain to plan around": ["සැලකිලිමත් විය යුතු තද වැසි", "கவனிக்க வேண்டிய கனமழை"],
  "Maha season": ["මහ කන්නය", "பெரும்போகம்"], "Yala season": ["යල කන්නය", "சிறுபோகம்"],
  // statuses and levels
  "Low": ["අඩු", "குறைவு"], "Moderate": ["මධ්‍යම", "மிதமானது"], "High": ["ඉහළ", "அதிகம்"], "Very high": ["ඉතා ඉහළ", "மிக அதிகம்"],
  "Extreme": ["අධිකතම", "தீவிரம்"], "Comfortable": ["සුවපහසුයි", "வசதியானது"], "Caution": ["අවධානයෙන්", "எச்சரிக்கை"],
  "Extreme caution": ["දැඩි අවධානය", "அதீத எச்சரிக்கை"], "Danger": ["අනතුර", "ஆபத்து"], "Extreme danger": ["දැඩි අනතුර", "மிகுந்த ஆபத்து"],
  "Good": ["හොඳයි", "நல்லது"], "Unhealthy for sensitive groups": ["සංවේදී අයට අහිතකරයි", "உணர்திறன் உள்ளோருக்கு ஆரோக்கியமற்றது"],
  "Unhealthy": ["අහිතකරයි", "ஆரோக்கியமற்றது"], "Very unhealthy": ["ඉතා අහිතකරයි", "மிகவும் ஆரோக்கியமற்றது"], "Hazardous": ["අනතුරුදායකයි", "அபாயகரமானது"],
  "Normal": ["සාමාන්‍යයි", "சாதாரணம்"], "Raised": ["ඉහළ ගොස්", "உயர்ந்துள்ளது"],
  "Very high or record": ["ඉතා ඉහළ හෝ වාර්තාගත", "மிக அதிகம் அல்லது சாதனை அளவு"], "Low (rivers)": ["අඩු (ගංගා)", "குறைவு (ஆறுகள்)"],
  "Usual": ["සාමාන්‍යයි", "வழக்கமானது"], "Higher than usual": ["සාමාන්‍යයට වඩා ඉහළ", "வழக்கத்தைவிட அதிகம்"],
  "Much higher than usual": ["සාමාන්‍යයට වඩා බොහෝ ඉහළ", "வழக்கத்தைவிட மிக அதிகம்"], "Lower than usual": ["සාමාන්‍යයට වඩා අඩු", "வழக்கத்தைவிடக் குறைவு"],
  "Above the wettest year on record": ["වාර්තාගත තෙත්ම වසරටත් වඩා ඉහළ", "பதிவான அதிக மழை ஆண்டையும் தாண்டியது"],
  "Little rain upstream": ["ඉහළ ප්‍රදේශවල සුළු වැසි", "மேல்பகுதியில் குறைந்த மழை"], "Some rain upstream": ["ඉහළ ප්‍රදේශවල යම් වැසි", "மேல்பகுதியில் சிறிது மழை"],
  "Heavy rain upstream": ["ඉහළ ප්‍රදේශවල තද වැසි", "மேல்பகுதியில் கனமழை"], "Very heavy rain upstream": ["ඉහළ ප්‍රදේශවල ඉතා තද වැසි", "மேல்பகுதியில் மிகக் கனமழை"],
  "Fine": ["සුදුසුයි", "நன்று"], "No warning": ["අනතුරු ඇඟවීමක් නැත", "எச்சரிக்கை இல்லை"], "Details": ["විස්තර", "விவரங்கள்"], "Take care": ["ප්‍රවේශම් වන්න", "கவனமாக இருங்கள்"], "Don't go out": ["මුහුදු යන්න එපා", "கடலுக்குச் செல்ல வேண்டாம்"],
  // weather words
  "Clear sky": ["පැහැදිලි අහස", "தெளிவான வானம்"], "Mainly clear": ["බොහෝදුරට පැහැදිලියි", "பெரும்பாலும் தெளிவு"],
  "Partly cloudy": ["අර්ධ වශයෙන් වලාකුළු", "பகுதி மேகமூட்டம்"], "Overcast": ["වලාකුළින් බරයි", "முழு மேகமூட்டம்"], "Fog": ["මීදුම", "மூடுபனி"],
  "Light drizzle": ["සැහැල්ලු පොද වැසි", "லேசான தூறல்"], "Drizzle": ["පොද වැසි", "தூறல்"], "Heavy drizzle": ["තද පොද වැසි", "கடும் தூறல்"],
  "Light rain": ["සැහැල්ලු වැසි", "லேசான மழை"], "Heavy rain": ["තද වැසි", "கனமழை"], "Light showers": ["සැහැල්ලු ප්‍රාදේශීය වැසි", "லேசான மழைப்பொழிவு"],
  "Showers": ["ප්‍රාදේශීය වැසි", "மழைப்பொழிவு"], "Violent showers": ["ඉතා තද වැසි", "கடும் மழைப்பொழிவு"],
  "Thunderstorm": ["ගිගුරුම් සහිත කුණාටු", "இடியுடன் கூடிய மழை"], "Thunderstorm, hail": ["ගිගුරුම් සහ හිම කැට", "இடியும் ஆலங்கட்டியும்"],
  // live sky
  "Imagery": ["රූප", "படங்கள்"], "Clouds": ["වලාකුළු", "மேகங்கள்"], "Storm tops": ["කුණාටු මුදුන්", "புயல் உச்சிகள்"],
  "True colour": ["සැබෑ වර්ණ", "உண்மை நிறம்"], "Off": ["නැත", "இல்லை"], "Satellite": ["චන්ද්‍රිකාව", "செயற்கைக்கோள்"],
  "NASA (5 h late)": ["NASA (පැය 5 ප්‍රමාද)", "NASA (5 மணி நேரத் தாமதம்)"],
  "Next 3 hours (satellite nowcast)": ["ඉදිරි පැය 3 (චන්ද්‍රිකා ආසන්න අනාවැකිය)", "அடுத்த 3 மணி நேரம் (செயற்கைக்கோள் உடனடி முன்னறிவிப்பு)"],
  "Then up to 12 hours (forecast model)": ["ඉන්පසු පැය 12 දක්වා (අනාවැකි ආකෘතිය)", "பின்னர் 12 மணி நேரம் வரை (முன்னறிவிப்பு மாதிரி)"],
  "Shade districts by tomorrow's forecast": ["හෙට අනාවැකිය අනුව දිස්ත්‍රික්ක වර්ණ කරන්න", "நாளைய முன்னறிவிப்பின்படி மாவட்டங்களுக்கு நிறமிடு"],
  // added 10 Dec: labels, district names and conditions that showed in English
  "Forecasts scored": ["ලකුණු දුන් අනාවැකි", "மதிப்பிடப்பட்ட முன்னறிவிப்புகள்"],
  "Live skill vs climatology": ["සජීවී කුසලතාව (දේශගුණයට සාපේක්ෂව)", "நேரடித் திறன் (காலநிலைக்கு எதிராக)"],
  "Live Brier score": ["සජීවී Brier ලකුණ", "நேரடி Brier மதிப்பெண்"],
  "Date": ["දිනය", "தேதி"],
  "Published forecast = hybrid.": ["ප්‍රකාශිත අනාවැකිය = hybrid.", "வெளியிடப்பட்ட முன்னறிவிப்பு = hybrid."],
  "US AQI now": ["දැන් US AQI", "இப்போது US AQI"],
  "PM2.5 (fine particles)": ["PM2.5 (සියුම් අංශු)", "PM2.5 (நுண் துகள்கள்)"],
  "Ozone (O₃)": ["ඕසෝන් (O₃)", "ஓசோன் (O₃)"],
  "Nitrogen dioxide (NO₂)": ["නයිට්‍රජන් ඩයොක්සයිඩ් (NO₂)", "நைட்ரஜன் டை ஆக்சைடு (NO₂)"],
  "Sulphur dioxide (SO₂)": ["සල්ෆර් ඩයොක්සයිඩ් (SO₂)", "சல்பர் டை ஆக்சைடு (SO₂)"],
  "Carbon monoxide (CO)": ["කාබන් මොනොක්සයිඩ් (CO)", "கார்பன் மோனாக்சைடு (CO)"],
  "Air quality is fine for everyone.": ["වාතයේ ගුණත්වය සැමට හොඳයි.", "காற்றின் தரம் அனைவருக்கும் நல்லது."],
  "Fine for most people. Unusually sensitive people may want to cut back long or heavy outdoor exertion.": ["බොහෝ දෙනාට ගැටලුවක් නැත. ඉතා සංවේදී අය දිගු වේලාවක් හෝ බරට එළිමහනේ වෙහෙසීම අඩු කිරීම හොඳයි.", "பெரும்பாலானோருக்குப் பிரச்சினை இல்லை. மிக உணர்திறன் உள்ளவர்கள் நீண்ட நேர அல்லது கடுமையான வெளிப்புற உழைப்பைக் குறைக்கலாம்."],
  "Children, older adults and people with asthma or heart or lung disease should reduce long or heavy outdoor exertion.": ["ළමුන්, වැඩිහිටියන් සහ ඇදුම, හෘද හෝ පෙනහළු රෝග ඇති අය දිගු වේලාවක් හෝ බරට එළිමහනේ වෙහෙසීම අඩු කළ යුතුය.", "குழந்தைகள், முதியவர்கள், ஆஸ்துமா அல்லது இதய, நுரையீரல் நோய் உள்ளவர்கள் நீண்ட நேர அல்லது கடுமையான வெளிப்புற உழைப்பைக் குறைக்க வேண்டும்."],
  "Everyone should reduce long or heavy outdoor exertion; sensitive groups should avoid it.": ["සැමදෙනාම දිගු වේලාවක් හෝ බරට එළිමහනේ වෙහෙසීම අඩු කළ යුතුය; සංවේදී අය එයින් වැළකිය යුතුය.", "அனைவரும் நீண்ட நேர அல்லது கடுமையான வெளிப்புற உழைப்பைக் குறைக்க வேண்டும்; உணர்திறன் உள்ளவர்கள் அதைத் தவிர்க்க வேண்டும்."],
  "Avoid long or heavy outdoor exertion. Sensitive groups should stay indoors.": ["දිගු වේලාවක් හෝ බරට එළිමහනේ වෙහෙසීමෙන් වළකින්න. සංවේදී අය ගෘහස්ථව සිටිය යුතුය.", "நீண்ட நேர அல்லது கடுமையான வெளிப்புற உழைப்பைத் தவிருங்கள். உணர்திறன் உள்ளவர்கள் வீட்டுக்குள் இருக்க வேண்டும்."],
  "Everyone should avoid outdoor exertion.": ["සැමදෙනාම එළිමහනේ වෙහෙසීමෙන් වැළකිය යුතුය.", "அனைவரும் வெளிப்புற உழைப்பைத் தவிர்க்க வேண்டும்."],
  "Dry spell:": ["වියළි කාලය:", "வறண்ட காலம்:"],
  "Today – Tomorrow": ["අද – හෙට", "இன்று – நாளை"],
  "Green alert": ["කොළ අනතුරු ඇඟවීම", "பச்சை எச்சரிக்கை"],
  "Orange alert": ["තැඹිලි අනතුරු ඇඟවීම", "செம்மஞ்சள் எச்சரிக்கை"],
  "Red alert": ["රතු අනතුරු ඇඟවීම", "சிவப்பு எச்சரிக்கை"],
  "GDACS report": ["GDACS වාර්තාව", "GDACS அறிக்கை"],
  "River flow (past week + forecast)": ["ගංගා ප්‍රවාහය (පසුගිය සතිය + අනාවැකිය)", "ஆற்று ஓட்டம் (கடந்த வாரம் + முன்னறிவிப்பு)"],
  "Long-term average": ["දිගුකාලීන සාමාන්‍යය", "நீண்டகாலச் சராசரி"],
  "Wettest year on record": ["වාර්තාගත වැඩිම වැසි වසර", "பதிவில் அதிக மழை பெய்த ஆண்டு"],
  "Flow (past week + 10-day forecast)": ["ප්‍රවාහය (පසුගිය සතිය + දින 10 අනාවැකිය)", "ஓட்டம் (கடந்த வாரம் + 10 நாள் முன்னறிவிப்பு)"],
  "Last 24 hours": ["පසුගිය පැය 24", "கடந்த 24 மணி நேரம்"],
  "1–3 days ago": ["දින 1–3 කට පෙර", "1–3 நாட்களுக்கு முன்"],
  "Earlier this week": ["මෙම සතියේ කලින්", "இந்த வாரம் முன்னதாக"],
  "When (Sri Lanka time)": ["කවදාද (ශ්‍රී ලංකා වේලාව)", "எப்போது (இலங்கை நேரம்)"],
  "From Sri Lanka": ["ශ්‍රී ලංකාවේ සිට", "இலங்கையிலிருந்து"],
  "Tsunami source zone": ["සුනාමි ප්‍රභව කලාපය", "சுனாமி மூல வலயம்"],
  "Compare year": ["සසඳන වසර", "ஒப்பிடும் ஆண்டு"],
  "Typical range (P10–P90)": ["සාමාන්‍ය පරාසය (P10–P90)", "வழக்கமான வரம்பு (P10–P90)"],
  "NEM": ["ඊසාන", "வடகிழக்கு"],
  "FIM": ["1 අන්තර්", "1ம் இடை"],
  "SWM": ["නිරිත", "தென்மேற்கு"],
  "SIM": ["2 අන්තර්", "2ம் இடை"],
  "Colombo": ["කොළඹ", "கொழும்பு"],
  "Gampaha": ["ගම්පහ", "கம்பஹா"],
  "Kalutara": ["කළුතර", "களுத்துறை"],
  "Kandy": ["මහනුවර", "கண்டி"],
  "Matale": ["මාතලේ", "மாத்தளை"],
  "Nuwara Eliya": ["නුවරඑළිය", "நுவரெலியா"],
  "Galle": ["ගාල්ල", "காலி"],
  "Matara": ["මාතර", "மாத்தறை"],
  "Hambantota": ["හම්බන්තොට", "அம்பாந்தோட்டை"],
  "Dambulla": ["දඹුල්ල", "தம்புள்ளை"],
  "Negombo": ["මීගමුව", "நீர்கொழும்பு"],
  "Bentota": ["බෙන්තොට", "பெந்தோட்டை"],
  "Galle & Unawatuna": ["ගාල්ල සහ උණවටුන", "காலி மற்றும் உனவட்டுனா"],
  "Unawatuna": ["උණවටුන", "உனவட்டுனா"],
  "Mirissa": ["මිරිස්ස", "மிரிஸ்ஸ"],
  "Tangalle": ["තංගල්ල", "தங்காலை"],
  "Arugam Bay": ["ආරුගම් බොක්ක", "அறுகம்பை"],
  "Pasikudah": ["පාසිකුඩා", "பாசிக்குடா"],
  "Trincomalee & Nilaveli": ["ත්‍රිකුණාමලය සහ නිලාවේලි", "திருகோணமலை மற்றும் நிலாவெளி"],
  "Nilaveli": ["නිලාවේලි", "நிலாவெளி"],
  "Ella": ["ඇල්ල", "எல்ல"],
  "Sigiriya & Dambulla": ["සීගිරිය සහ දඹුල්ල", "சீகிரியா மற்றும் தம்புள்ளை"],
  "Sigiriya": ["සීගිරිය", "சீகிரியா"],
  "Kalpitiya": ["කල්පිටිය", "கற்பிட்டி"],
  "Chilaw": ["හලාවත", "சிலாபம்"],
  "Beruwala": ["බේරුවල", "பேருவளை"],
  "Point Pedro": ["පේදුරු තුඩුව", "பருத்தித்துறை"],
  "Jaffna": ["යාපනය", "யாழ்ப்பாணம்"],
  "Kilinochchi": ["කිලිනොච්චිය", "கிளிநொச்சி"],
  "Mannar": ["මන්නාරම", "மன்னார்"],
  "Vavuniya": ["වවුනියාව", "வவுனியா"],
  "Mullaitivu": ["මුලතිව්", "முல்லைத்தீவு"],
  "Batticaloa": ["මඩකලපුව", "மட்டக்களப்பு"],
  "Ampara": ["අම්පාර", "அம்பாறை"],
  "Trincomalee": ["ත්‍රිකුණාමලය", "திருகோணமலை"],
  "Kurunegala": ["කුරුණෑගල", "குருணாகல்"],
  "Puttalam": ["පුත්තලම", "புத்தளம்"],
  "Anuradhapura": ["අනුරාධපුරය", "அநுராதபுரம்"],
  "Polonnaruwa": ["පොළොන්නරුව", "பொலன்னறுவை"],
  "Badulla": ["බදුල්ල", "பதுளை"],
  "Monaragala": ["මොණරාගල", "மொனராகலை"],
  "Ratnapura": ["රත්නපුර", "இரத்தினபுரி"],
  "Kegalle": ["කෑගල්ල", "கேகாலை"],
  "Clear sky · feels like": ["පැහැදිලි අහස · දැනෙන්නේ", "தெளிவான வானம் · உணர்வது"],
  "Mainly clear · feels like": ["බොහෝදුරට පැහැදිලියි · දැනෙන්නේ", "பெரும்பாலும் தெளிவு · உணர்வது"],
  "Partly cloudy · feels like": ["අර්ධ වශයෙන් වලාකුළු · දැනෙන්නේ", "பகுதி மேகமூட்டம் · உணர்வது"],
  "Overcast · feels like": ["වලාකුළින් බරයි · දැනෙන්නේ", "முழு மேகமூட்டம் · உணர்வது"],
  "Fog · feels like": ["මීදුම · දැනෙන්නේ", "மூடுபனி · உணர்வது"],
  "Light drizzle · feels like": ["සැහැල්ලු පොද වැසි · දැනෙන්නේ", "லேசான தூறல் · உணர்வது"],
  "Drizzle · feels like": ["පොද වැසි · දැනෙන්නේ", "தூறல் · உணர்வது"],
  "Heavy drizzle · feels like": ["තද පොද වැසි · දැනෙන්නේ", "கடும் தூறல் · உணர்வது"],
  "Light rain · feels like": ["සැහැල්ලු වැසි · දැනෙන්නේ", "லேசான மழை · உணர்வது"],
  "Rain · feels like": ["වැසි · දැනෙන්නේ", "மழை · உணர்வது"],
  "Heavy rain · feels like": ["තද වැසි · දැනෙන්නේ", "கனமழை · உணர்வது"],
  "Light showers · feels like": ["සැහැල්ලු ප්‍රාදේශීය වැසි · දැනෙන්නේ", "லேசான மழைப்பொழிவு · உணர்வது"],
  "Showers · feels like": ["ප්‍රාදේශීය වැසි · දැනෙන්නේ", "மழைப்பொழிவு · உணர்வது"],
  "Violent showers · feels like": ["ඉතා තද වැසි · දැනෙන්නේ", "கடும் மழைப்பொழிவு · உணர்வது"],
  "Thunderstorm · feels like": ["ගිගුරුම් සහිත කුණාටු · දැනෙන්නේ", "இடியுடன் கூடிய மழை · உணர்வது"],
  "Thunderstorm, hail · feels like": ["ගිගුරුම් සහ හිම කැට · දැනෙන්නේ", "இடியும் ஆலங்கட்டியும் · உணர்வது"],
  "Temperature": ["උෂ්ණත්වය", "வெப்பநிலை"],
  "Dry spell": ["වියළි කාලය", "வறண்ட காலம்"],
  "Dry spells": ["වියළි කාල", "வறண்ட காலங்கள்"],
  "normal": ["සාමාන්‍ය", "வழக்கம்"],
  "days ago": ["දිනවලට පෙර", "நாட்களுக்கு முன்"],
  "Magnitude": ["විශාලත්වය", "அளவு"],
  "Depth": ["ගැඹුර", "ஆழம்"],
  "Where": ["කොහේද", "எங்கே"],
  "Note": ["සටහන", "குறிப்பு"],
  "Loading the test results": ["පරීක්ෂණ ප්‍රතිඵල ලැබෙමින්", "சோதனை முடிவுகள் ஏற்றப்படுகின்றன"],
  "Loading imagery": ["රූප ලැබෙමින්", "படங்கள் ஏற்றப்படுகின்றன"],
  "Usually": ["සාමාන්‍යයෙන්", "வழக்கமாக"],
  "Forecast chance": ["අනාවැකි ඉඩ", "முன்னறிவிப்பு வாய்ப்பு"],
  "Usual chance for this date": ["මේ දිනයට සාමාන්‍ය ඉඩ", "இந்தத் தேதிக்கான வழக்கமான வாய்ப்பு"],
  "Rain means 1 mm or more in the day: enough to wet the ground": ["වැසි යනු දවසට මි.මී. 1 ක් හෝ වැඩි ප්‍රමාණයකි: බිම තෙත් කිරීමට ප්‍රමාණවත්", "மழை என்பது நாளில் 1 மி.மீ. அல்லது அதற்கு மேல்: தரையை நனைக்கும் அளவு"],
  "Heavy-rain chances are small, so the bars have their own scale": ["තද වැසි ඉඩ කුඩා බැවින් තීරුවලට වෙනම පරිමාණයක් ඇත", "கனமழை வாய்ப்புகள் சிறியவை, எனவே பட்டைகளுக்குத் தனி அளவுகோல்"],
  "Chance of 50 mm +": ["මි.මී. 50 + ඉඩ", "50 மி.மீ. + வாய்ப்பு"],
  "Chance of 1–9.9 mm": ["මි.මී. 1–9.9 ඉඩ", "1–9.9 மி.மீ. வாய்ப்பு"],
  "Chance of 10–49.9 mm": ["මි.මී. 10–49.9 ඉඩ", "10–49.9 மி.மீ. வாய்ப்பு"],
  "Rain map": ["වැසි සිතියම", "மழை வரைபடம்"], "Satellite clouds": ["චන්ද්‍රිකා වලාකුළු", "செயற்கைக்கோள் மேகங்கள்"], "View": ["දසුන", "காட்சி"],
  "▶ Play": ["▶ වාදනය කරන්න", "▶ இயக்கு"], "Pause": ["විරාම කරන්න", "இடைநிறுத்து"], "Play": ["වාදනය කරන්න", "இயக்கு"],
  // rivers
  "Main rivers": ["ප්‍රධාන ගංගා", "முக்கிய ஆறுகள்"], "Reservoir watch": ["ජලාශ නිරීක්ෂණය", "நீர்த்தேக்கக் கண்காணிப்பு"],
  "River gauging station": ["ගංගා මිනුම් මධ්‍යස්ථානය", "ஆற்று அளவீட்டு நிலையம்"], "Reservoir": ["ජලාශය", "நீர்த்தேக்கம்"],
  "Rivers: flow vs usual for the date. Reservoirs: rain upstream.": ["ගංගා: දිනයට සාමාන්‍ය ප්‍රවාහයට සාපේක්ෂව. ජලාශ: ඉහළ ප්‍රදේශවල වැසි.", "ஆறுகள்: அந்நாளின் வழக்கமான ஓட்டத்துடன் ஒப்பீடு. நீர்த்தேக்கங்கள்: மேல்பகுதி மழை."],
  // around the island
  "Where's good this week": ["මෙම සතියේ හොඳ ස්ථාන", "இந்த வாரம் எங்கே நல்லது"],
  "Sea for fishermen, next 3 days": ["ධීවරයින් සඳහා මුහුද, ඉදිරි දින 3", "மீனவர்களுக்கான கடல், அடுத்த 3 நாட்கள்"],
  "Coast": ["වෙරළ", "கரை"], "Area": ["ප්‍රදේශය", "பகுதி"], "Good days": ["හොඳ දින", "நல்ல நாட்கள்"],
  "Sun a day": ["දිනකට හිරු එළිය", "நாளொன்றுக்கு வெயில்"], "Rain, week": ["වැසි, සතිය", "மழை, வாரம்"], "Notes": ["සටහන්", "குறிப்புகள்"],
  "West coast": ["බටහිර වෙරළ", "மேற்குக் கரை"], "South coast": ["දකුණු වෙරළ", "தெற்குக் கரை"], "East coast": ["නැගෙනහිර වෙරළ", "கிழக்குக் கரை"],
  "North": ["උතුර", "வடக்கு"], "Hill country": ["කඳුකරය", "மலைநாடு"], "Cultural triangle": ["සංස්කෘතික ත්‍රිකෝණය", "கலாச்சார முக்கோணம்"], "Wildlife": ["වනජීවී", "வனவிலங்கு"],
  // quakes, monsoon, heavy
  "Official tsunami warnings for Sri Lanka": ["ශ්‍රී ලංකාව සඳහා නිල සුනාමි අනතුරු ඇඟවීම්", "இலங்கைக்கான அதிகாரப்பூர்வ சுனாமி எச்சரிக்கைகள்"],
  "Natural warning signs: act without waiting": ["ස්වාභාවික අනතුරු සලකුණු: බලා නොසිට ක්‍රියා කරන්න", "இயற்கை எச்சரிக்கை அறிகுறிகள்: காத்திருக்காமல் செயல்படுங்கள்"],
  "This week's earthquakes": ["මෙම සතියේ භූමිකම්පා", "இந்த வார நிலநடுக்கங்கள்"],
  "Research only. This is not a warning service.": ["පර්යේෂණ සඳහා පමණි. මෙය අනතුරු ඇඟවීමේ සේවාවක් නොවේ.", "ஆய்வுக்காக மட்டுமே. இது எச்சரிக்கை சேவை அல்ல."],
  "Monsoon & rainfall dashboard": ["මෝසම් සහ වර්ෂාපතන පුවරුව", "பருவமழை மற்றும் மழைப்பொழிவுத் தகவல்"],
  "Monthly rainfall vs normal": ["සාමාන්‍යයට සාපේක්ෂව මාසික වර්ෂාපතනය", "வழக்கத்துடன் ஒப்பிட்ட மாதாந்திர மழை"],
  "Season totals by year": ["වසර අනුව කන්න මුළු එකතුව", "ஆண்டுவாரியான பருவ மொத்தம்"],
  "Heavy-rain risk tracker": ["අධික වැසි අවදානම් නිරීක්ෂකය", "கனமழை அபாயக் கண்காணிப்பு"],
};

// Whole safety messages, keyed; HTML allowed.
const T = {
  lightning: [
    "<b>අකුණු ආරක්ෂාව:</b> ගිගුරුම් හඬ ඇසුණු විට ගොඩනැගිල්ලක් හෝ වසා ඇති වාහනයක් තුළට යන්න. විවෘත කුඹුරු, වෙරළ සහ ජලාශවලින් ඉවත් වන්න; තනි ගස් සහ ලෝහ වැටවලින් ඈත් වන්න. අවසන් ගිගුරුමෙන් පසු විනාඩි 30 ක් රැඳී සිටින්න. ලොව වැඩිම අකුණු මරණ අනුපාත ඇති රටක් ශ්‍රී ලංකාවයි; බොහෝ ගොදුරු එළිමහනේ වැඩ කරන හෝ ඇවිදින අයයි.",
    "<b>மின்னல் பாதுகாப்பு:</b> இடிச் சத்தம் கேட்டால் கட்டடத்துக்குள் அல்லது மூடிய வாகனத்துக்குள் செல்லுங்கள். திறந்த வயல்கள், கடற்கரை, நீர்நிலைகளிலிருந்து விலகுங்கள்; தனி மரங்கள், உலோக வேலிகளிலிருந்து தூரமாக இருங்கள். கடைசி இடிக்குப் பின் 30 நிமிடம் காத்திருங்கள். உலகில் மின்னல் உயிரிழப்பு விகிதம் அதிகமுள்ள நாடுகளில் இலங்கையும் ஒன்று; பாதிக்கப்படுவோரில் பெரும்பாலானோர் வெளியில் வேலை செய்பவர்கள் அல்லது நடப்பவர்கள்.",
  ],
  landslide_intro: [
    "පසුගිය පැය 24 තුළ වැසි <b>මි.මී. 75</b> (1 වන මට්ටම, අවධානයෙන් සිටින්න), <b>මි.මී. 100</b> (2 වන මට්ටම, ඉවත් වීමට සූදානම් වන්න) හෝ <b>මි.මී. 150</b> (3 වන මට්ටම, ඉවත් වන්න) ඉක්මවූ විට NBRO නායයෑම් අනතුරු ඇඟවීම් නිකුත් කරයි. මෙහි: නායයෑම් අවදානම් දිස්ත්‍රික්කවල {day} වැසි, වෘත්තීය අනාවැකි පහකින්.",
    "கடந்த 24 மணி நேர மழை <b>75 மி.மீ.</b> (நிலை 1, கவனம்), <b>100 மி.மீ.</b> (நிலை 2, வெளியேறத் தயாராகுங்கள்) அல்லது <b>150 மி.மீ.</b> (நிலை 3, வெளியேறுங்கள்) ஐத் தாண்டும்போது NBRO நிலச்சரிவு எச்சரிக்கைகளை வெளியிடுகிறது. இங்கே: நிலச்சரிவு அபாயமுள்ள மாவட்டங்களில் {day} மழை, ஐந்து தொழில்முறை முன்னறிவிப்புகளிலிருந்து.",
  ],
  official_ls: [
    "<b>නිල අනතුරු ඇඟවීම් සඳහා NBRO සහ ආපදා කළමනාකරණ මධ්‍යස්ථානය (හදිසි ඇමතුම 117) අනුගමනය කරන්න.</b>",
    "<b>அதிகாரப்பூர்வ எச்சரிக்கைகளுக்கு NBRO மற்றும் அனர்த்த முகாமைத்துவ நிலையத்தை (அவசர இலக்கம் 117) பின்பற்றுங்கள்.</b>",
  ],
  sea_rule: [
    "<b>මුහුදු යන්න එපා:</b> පැයට කි.මී. 60 හෝ ඊට වැඩි සුළං හමායාම්, හෝ මීටර් 2.5 හෝ ඊට වැඩි රළ. <b>ප්‍රවේශම් වන්න:</b> පැයට කි.මී. 50 හෝ ඊට වැඩි සුළං හමායාම්, හෝ මීටර් 1.5 හෝ ඊට වැඩි රළ. මෙය Open-Meteo සුළං සහ රළ අනාවැකි මත අපගේ සරල නීතියකි; පරීක්ෂණ ප්‍රතිඵලය පහතින්. කුණාටු පැය කිහිපයකින් ඇති විය හැක: <b>නිල මුහුදු අනාවැකි සහ අනතුරු ඇඟවීම් කාලගුණ විද්‍යා දෙපාර්තමේන්තුවෙනි</b> (<a href=\"https://www.meteo.gov.lk\">meteo.gov.lk</a>).",
    "<b>கடலுக்குச் செல்ல வேண்டாம்:</b> மணிக்கு 60 கி.மீ. அல்லது அதற்கு மேல் காற்று வீச்சு, அல்லது 2.5 மீ. அல்லது அதற்கு மேல் அலைகள். <b>கவனமாக இருங்கள்:</b> மணிக்கு 50 கி.மீ. அல்லது அதற்கு மேல் காற்று வீச்சு, அல்லது 1.5 மீ. அல்லது அதற்கு மேல் அலைகள். இது Open-Meteo காற்று, அலை முன்னறிவிப்புகளில் எங்கள் எளிய விதி; சோதனை முடிவு கீழே. புயல் சில மணி நேரத்தில் உருவாகலாம்: <b>அதிகாரப்பூர்வ கடல் முன்னறிவிப்புகளும் எச்சரிக்கைகளும் வளிமண்டலவியல் திணைக்களத்தினுடையவை</b> (<a href=\"https://www.meteo.gov.lk\">meteo.gov.lk</a>).",
  ],
  sea_result: [
    "<b>ප්‍රතිඵල සමඟ පරීක්ෂා කළා (පරීක්ෂණය අසමත්):</b> වෙරළ ස්ථාන 14 ක වසරක (නොවැ. 2025 – දෙසැ. 2026, නීති කලින්ම නියම කළා) රළ අනාවැකි සාමාන්‍යයෙන් මීටර් 0.16 ක් ඇතුළත වුවත්, ‘ඊයේ වගේම මුහුද’ යන සරල අනුමානයට වඩා හොඳ නොවීය. ‘ප්‍රවේශම් වන්න’ දින 10 න් 8 ක් අල්ලා ගත් නමුත්, ‘මුහුදු යන්න එපා’ ඉතා රළු දින වලින් අල්ලා ගත්තේ 3 න් 1 ක් පමණි. <b>මුහුදු යාමට පෙර සෑම විටම කාලගුණ විද්‍යා දෙපාර්තමේන්තුවේ අනතුරු ඇඟවීම් බලන්න.</b> (<a href=\"https://github.com/X-355/lanka-weather/blob/main/experiments/sea_test/RULES.md\">විස්තර</a>)",
    "<b>முடிவுகளுடன் சரிபார்க்கப்பட்டது (சோதனையில் தோற்றது):</b> 14 கடலோர இடங்களில் ஒரு வருடத்தில் (நவ. 2025 – டிச. 2026, விதிகள் முன்கூட்டியே நிர்ணயிக்கப்பட்டன) அலை முன்னறிவிப்புகள் பொதுவாக 0.16 மீ. க்குள் இருந்தாலும், ‘நேற்றைப் போலவே கடல்’ என்ற எளிய ஊகத்தைவிட சிறப்பாக இல்லை. ‘கவனமாக இருங்கள்’ 10 இல் 8 நாட்களைப் பிடித்தது, ஆனால் ‘கடலுக்குச் செல்ல வேண்டாம்’ மிகக் கொந்தளிப்பான நாட்களில் 3 இல் 1 ஐ மட்டுமே பிடித்தது. <b>கடலுக்குச் செல்லும் முன் எப்போதும் வளிமண்டலவியல் திணைக்களத்தின் எச்சரிக்கைகளைப் பாருங்கள்.</b> (<a href=\"https://github.com/X-355/lanka-weather/blob/main/experiments/sea_test/RULES.md\">விவரங்கள்</a>)",
  ],
  sea_fix_result: [
    "<b>නිවැරදි කිරීමක් ද පරීක්ෂා කළා (එය ද අසමත්):</b> නොදුටු මාස වලදී (ජූනි–දෙසැ. 2026) නිවැරදි කළ රළ අනාවැකි හොඳ විය (සාමාන්‍යයෙන් මීටර් 0.1 ක් ඇතුළත, \"ඊයේ මෙන්\" ට වඩා හොඳයි), නමුත් \"මුහුදු යන්න එපා\" ඉතා රළු දින 10 න් 4 ක් පමණක් හඳුනා ගත්තේය. බොහෝ මග හැරීම් සුළං වේගයේ හදිසි වැඩිවීම් නිසා, විශේෂයෙන් නිරිත දිග මෝසමේදී හම්බන්තොට සහ මන්නාරම අසල. ඊළඟ පියවර: වෙරළ කාලගුණ මධ්‍යස්ථානවල මනින ලද සුළං සමඟ පරීක්ෂා කිරීම.",
    "<b>ஒரு திருத்தமும் சோதிக்கப்பட்டது (அதுவும் தோற்றது):</b> பார்க்காத மாதங்களில் (ஜூன்–டிச. 2026) திருத்திய அலை முன்னறிவிப்புகள் நன்றாக இருந்தன (வழக்கமாக 0.1 மீ. க்குள், \"நேற்று போல\" என்பதைவிடச் சிறந்தது), ஆனால் \"கடலுக்குச் செல்ல வேண்டாம்\" மிகக் கொந்தளிப்பான 10 நாட்களில் 4 ஐ மட்டுமே கண்டது. பெரும்பாலான தவறவிடல்கள் காற்றின் திடீர் வேகத்தால், குறிப்பாகத் தென்மேற்குப் பருவமழையின்போது அம்பாந்தோட்டை, மன்னார் அருகே. அடுத்த படி: கடலோர வானிலை நிலையங்களின் அளந்த காற்றுடன் சரிபார்த்தல்.",
  ],
  // Tsunami: the whole of each safety message, never half-translated (static ones are marked data-tr="key" in index.html).
  tsunami_official: [
    'ශ්‍රී ලංකාව සඳහා <b>නිල සුනාමි අනතුරු ඇඟවීම්</b> නිකුත් කරන්නේ <a href="https://www.meteo.gov.lk" rel="noopener">කාලගුණ විද්‍යා දෙපාර්තමේන්තුව</a> (ජාතික සුනාමි අනතුරු ඇඟවීමේ මධ්‍යස්ථානය) සහ <a href="https://www.dmc.gov.lk" rel="noopener">ආපදා කළමනාකරණ මධ්‍යස්ථානය</a> විසිනි. හදිසි ඇමතුම: <b>117</b>. කලාපීය නිවේදන: <a href="https://tsunami.incois.gov.in" rel="noopener">INCOIS (ඉන්දියාව)</a>.',
    'இலங்கைக்கான <b>அதிகாரப்பூர்வ சுனாமி எச்சரிக்கைகளை</b> <a href="https://www.meteo.gov.lk" rel="noopener">வளிமண்டலவியல் திணைக்களம்</a> (தேசிய சுனாமி எச்சரிக்கை மையம்) மற்றும் <a href="https://www.dmc.gov.lk" rel="noopener">அனர்த்த முகாமைத்துவ நிலையம்</a> வெளியிடுகின்றன. அவசர இலக்கம்: <b>117</b>. பிராந்திய அறிவிப்புகள்: <a href="https://tsunami.incois.gov.in" rel="noopener">INCOIS (இந்தியா)</a>.',
  ],
  tsunami_signs_intro: [
    "ඔබ මුහුදු වෙරළේ සිටියදී මේවායින් එකක් හෝ සිදු වුවහොත්, වහාම මුහුදෙන් ඉවත් වී උස් බිමකට හෝ රට ඇතුළට යන්න. ළඟ ඇති වන සුනාමියක් නිල අනතුරු ඇඟවීමකට පෙර, මිනිත්තු කිහිපයකින් පැමිණිය හැකිය.",
    "நீங்கள் கடற்கரையில் இருக்கும்போது இவற்றில் ஏதேனும் ஒன்று நடந்தால், உடனே கடலிலிருந்து விலகி உயரமான இடத்துக்கோ உள்நாட்டுக்கோ செல்லுங்கள். அருகில் உருவாகும் சுனாமி, அதிகாரப்பூர்வ எச்சரிக்கைக்கு முன்பே சில நிமிடங்களில் வரலாம்.",
  ],
  tsunami_feel: ["ප්‍රබල, හෝ දිගු වේලාවක් පවතින භූමිකම්පාවක් <b>දැනුණොත්</b>.", "வலுவான அல்லது நீண்ட நேரம் நீடிக்கும் நிலநடுக்கத்தை <b>உணர்ந்தால்</b>."],
  tsunami_see: ["මුහුද හදිසියේ ආපසු බැස යන බව (මුහුදු පත්ල පෙනෙන සේ) හෝ ඉහළ නගින බව <b>දුටුවොත්</b>.", "கடல் திடீரென்று பின்வாங்குவதை (கடல் தரை தெரியும்படி) அல்லது உயர்வதை <b>கண்டால்</b>."],
  tsunami_hear: ["මුහුදෙන් මහා ගර්ජනාවක් <b>ඇසුණොත්</b>.", "கடலிலிருந்து பெரும் இரைச்சல் <b>கேட்டால்</b>."],
  tsunami_stay: [
    'නිලධාරීන් ආරක්ෂිත යැයි පවසන තුරු වෙරළෙන් ඈත්ව සිටින්න; සුනාමි රළ කිහිපයක් ලෙස පැමිණේ. මඟපෙන්වීම: <a href="https://itic.ioc-unesco.org" rel="noopener">ජාත්‍යන්තර සුනාමි තොරතුරු මධ්‍යස්ථානය (UNESCO/IOC)</a>.',
    'அதிகாரிகள் பாதுகாப்பானது என்று சொல்லும் வரை கடற்கரையிலிருந்து விலகி இருங்கள்; சுனாமி பல அலைகளாக வரும். வழிகாட்டல்: <a href="https://itic.ioc-unesco.org" rel="noopener">சர்வதேச சுனாமி தகவல் மையம் (UNESCO/IOC)</a>.',
  ],
  tsunami_quiet: [
    "<b>පසුගිය පැය {hours} තුළ සුනාමි ප්‍රභව කලාපයක විශාල, නොගැඹුරු භූමිකම්පාවක් සිදු වී නැත.</b> මෙම පිටුව භූමිකම්පා පමණක් නිරීක්ෂණය කරයි; මෙය සුනාමි අනතුරු ඇඟවීමක් නොවේ. නිල අනතුරු ඇඟවීම් කාලගුණ විද්‍යා දෙපාර්තමේන්තුවෙන් සහ ආපදා කළමනාකරණ මධ්‍යස්ථානයෙන් ලැබේ.",
    "<b>கடந்த {hours} மணி நேரத்தில் சுனாமி மூல வலயத்தில் பெரிய, ஆழமற்ற நிலநடுக்கம் எதுவும் இல்லை.</b> இந்தப் பக்கம் நிலநடுக்கங்களை மட்டுமே கண்காணிக்கிறது; இது சுனாமி எச்சரிக்கை அல்ல. அதிகாரப்பூர்வ எச்சரிக்கைகள் வளிமண்டலவியல் திணைக்களம் மற்றும் அனர்த்த முகாமைத்துவ நிலையத்திடமிருந்து வரும்.",
  ],
  tsunami_alert: [
    '<b>විශාල භූමිකම්පාවක්: විශාලත්වය {mag}, {place}</b>, {when} ({ago}), ශ්‍රී ලංකාවේ සිට කි.මී. {dist} ක් පමණ දුරින්, කි.මී. {depth} ක් ගැඹුරින්. <b>මෙම වෙබ් අඩවිය සුනාමි තර්ජනය තක්සේරු නොකරයි.</b> දැන්ම නිල නිවේදනය බලන්න: <a href="https://www.meteo.gov.lk" rel="noopener">කාලගුණ විද්‍යා දෙපාර්තමේන්තුව</a> · <a href="https://www.dmc.gov.lk" rel="noopener">ආපදා කළමනාකරණ මධ්‍යස්ථානය</a> · හදිසි ඇමතුම <b>117</b>. ඔබ වෙරළේ සිටියදී ප්‍රබල කම්පනයක් දැනුණොත්, හෝ මුහුද හදිසියේ බැසීම හෝ ඉහළ නැගීම දුටුවොත්, දැන්ම උස් බිමකට යන්න. අනතුරු ඇඟවීමක් එනතුරු බලා නොසිටින්න.',
    '<b>பெரிய நிலநடுக்கம்: அளவு {mag}, {place}</b>, {when} ({ago}), இலங்கையிலிருந்து சுமார் {dist} கி.மீ. தொலைவில், {depth} கி.மீ. ஆழத்தில். <b>இந்த இணையதளம் சுனாமி அச்சுறுத்தலை மதிப்பிடுவதில்லை.</b> இப்போதே அதிகாரப்பூர்வ அறிவிப்பைப் பாருங்கள்: <a href="https://www.meteo.gov.lk" rel="noopener">வளிமண்டலவியல் திணைக்களம்</a> · <a href="https://www.dmc.gov.lk" rel="noopener">அனர்த்த முகாமைத்துவ நிலையம்</a> · அவசர இலக்கம் <b>117</b>. நீங்கள் கடற்கரையில் இருக்கும்போது வலுவான அதிர்வை உணர்ந்தால், அல்லது கடல் திடீரென்று பின்வாங்குவதையோ உயர்வதையோ கண்டால், இப்போதே உயரமான இடத்துக்குச் செல்லுங்கள். எச்சரிக்கைக்காகக் காத்திருக்க வேண்டாம்.',
  ],
};

const col = LANG === "si" ? 0 : LANG === "ta" ? 1 : -1;
/** A whole translated message by key, or the English given. {day} etc. are filled from vars (translated if listed). */
export function tr(key, en, vars = {}) {
  let s = col >= 0 && T[key] ? T[key][col] : en;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, col >= 0 && D[v] ? D[v][col] : v);
  return s;
}
/** A short label. */
export const t = en => (col >= 0 && D[en] ? D[en][col] : en);

// Translate whole text pieces as they appear (leading/trailing symbols and spaces are kept).
const RE = /^([^\p{L}]*)([\p{L}][\s\S]*?[\p{L}.?!)]|[\p{L}])([^\p{L}.?!)]*)$/u;
function text(node) {
  const v = node.nodeValue;
  if (!v || !v.trim()) return;
  const m = v.match(RE);
  if (!m) return;
  const hit = D[m[2]] || D[m[2].replace(/\s+/g, " ")];
  if (hit) node.nodeValue = m[1] + hit[col] + m[3];
}
function walk(root) {
  if (root.nodeType === 3) return text(root);
  if (root.nodeType !== 1 || root.closest?.("script,style,textarea,input,.lang-switch")) return;
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) text(n);
}
// ---------------------------------------------------------------- whole sentences
// A sentence on the page becomes a template: numbers and known names become {0}, {1}…, tags become ⟦0⟧…⟦/0⟧. The same
// function makes the keys of the translation table (i18n-text.json, collected from every tab) and reads the live page,
// so one translated template covers every day's numbers. A block with an id'd element inside is never rewritten as a
// whole (code updates that element later), and nothing is translated in English.
const INLINE = new Set(["B", "I", "EM", "STRONG", "A", "SPAN", "CODE", "BR", "SMALL", "SUP", "SUB", "ABBR", "TIME", "KBD", "MARK", "U", "S", "WBR", "Q"]);
const VOID = new Set(["BR", "WBR"]);
let NAMES = [], NAME_RE = null, P = {};
export function addNames(list) {
  const set = new Set(NAMES);
  for (const n of list) if (n && n.length > 2 && !set.has(n)) { set.add(n); NAMES.push(n); }
  NAMES.sort((a, b) => b.length - a.length);
  const esc = NAMES.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  NAME_RE = NAMES.length ? new RegExp(`(?<![\\p{L}\\d])(?:${esc.join("|")})(?![\\p{L}])|\\d+(?:[.,:]\\d+)*`, "gu") : null;
}
const isInline = el => INLINE.has(el.tagName) && !el.id && [...el.children].every(isInline);
const inlineOnly = el => [...el.children].every(isInline);
/** The template key of an element (null if it has no words), with its values and tags. */
export function templ(el) {
  const vals = [], tags = [];
  let key = "";
  const gen = t => t.replace(/\s+/g, " ").replace(NAME_RE || /\d+(?:[.,:]\d+)*/gu, m => { vals.push(m); return `{${vals.length - 1}}`; });
  const rec = node => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) key += gen(c.nodeValue);
      else if (c.nodeType === 1) {
        const k = tags.length, h = c.cloneNode(false).outerHTML;
        tags.push(VOID.has(c.tagName) ? h : h.slice(0, h.lastIndexOf("</")));
        key += `⟦${k}⟧`;
        if (!VOID.has(c.tagName)) { rec(c); key += `⟦/${k}⟧`; }
      }
    }
  };
  rec(el);
  key = key.replace(/\s+/g, " ").trim();
  return /\p{L}{2}/u.test(key.replace(/⟦\/?\d+⟧|\{\d+\}/g, "")) ? { key, vals, tags } : null;
}
// Candidates: the largest elements whose content is only text and inline tags.
const SKIP = "script,style,textarea,input,select,option,svg,canvas,.lang-switch,.lang-note,[data-tr]";
function candidates(root) {
  const out = [];
  const visit = el => {
    if (el.matches?.(SKIP)) return;
    if (inlineOnly(el) && /\p{L}/u.test(el.textContent)) { out.push(el); return; }
    for (const c of el.children) visit(c);
  };
  if (root.nodeType === 1) {
    let top = root;   // climb to the largest inline-only ancestor, so a re-rendered part is read as a whole
    while (top.parentElement && top.parentElement !== document.body && inlineOnly(top.parentElement) && !top.parentElement.matches(SKIP)) top = top.parentElement;
    visit(top);
  }
  return out;
}
const done = new WeakMap();
function sentence(el) {
  if (done.get(el) === el.innerHTML) return true;
  const t = templ(el);
  if (!t && NAME_RE) {   // only numbers and names (a date such as "Thu 24 Dec"): translate the names in place
    const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      const v = n.nodeValue.replace(NAME_RE, m => D[m] ? D[m][col] : m);
      if (v !== n.nodeValue) n.nodeValue = v;
    }
    done.set(el, el.innerHTML);
    return true;
  }
  const hit = t && P[t.key];
  if (!hit || !hit[col]) return false;
  const html = hit[col]
    .replace(/\{(\d+)\}/g, (_, i) => { const v = t.vals[+i] ?? ""; return D[v] ? D[v][col] : v; })
    .replace(/⟦\/(\d+)⟧/g, (_, i) => { const m = t.tags[+i]?.match(/^<([a-zA-Z0-9]+)/); return m ? `</${m[1]}>` : ""; })
    .replace(/⟦(\d+)⟧/g, (_, i) => t.tags[+i] ?? "");
  el.innerHTML = html;
  done.set(el, el.innerHTML);
  return true;
}
function translate(root) {
  if (root.nodeType === 3) { if (root.parentElement) translate(root.parentElement); return; }
  if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
  for (const el of candidates(root)) {
    if (sentence(el)) continue;
    for (const c of el.querySelectorAll("*")) if (c.isConnected && el.contains(c)) sentence(c);   // whole block unknown: try its parts
    walk(el);
  }
  if (!inlineOnly(root)) walk(root);   // leftover words in mixed blocks
}

// For building the translation table (run in English by the collector script).
window.__lwI18n = { templ, addNames, candidates: () => candidates(document.body) };

export function startTranslator() {
  // the switch
  const box = document.querySelector(".lang-switch");
  if (box) {
    const SHORT = { en: "EN", si: "සිං", ta: "தமி" };
    box.innerHTML = Object.entries(LANGS).map(([k, v]) => `<button type="button" data-l="${k}" lang="${k}" title="${v}" aria-label="${v}" aria-pressed="${k === LANG}">${SHORT[k]}</button>`).join("");
    box.addEventListener("click", e => {
      const l = e.target.closest("button")?.dataset.l;
      if (!l || l === LANG) return;
      try { localStorage.setItem("lw-lang", l); } catch {}
      location.reload();
    });
  }
  if (col < 0) return;
  // Invite native speakers to report wording that reads wrong.
  const note = document.createElement("div");
  note.className = "lang-note";
  const issue = "https://github.com/X-355/lanka-weather/issues/new?title=" + encodeURIComponent(["Sinhala wording", "Tamil wording"][col]);
  note.innerHTML = ["මෙම වෙබ් අඩවිය සිංහලට පරිවර්තනය කර ඇත්තේ මෑතකදීය. යමක් වැරදියට හෝ අමුතු ලෙස කියවෙන්නේ නම් කරුණාකර අපට දන්වන්න: ",
    "இந்தத் தளம் அண்மையில் தமிழில் மொழிபெயர்க்கப்பட்டது. ஏதேனும் தவறாகவோ விசித்திரமாகவோ இருந்தால் எங்களுக்குத் தெரிவியுங்கள்: "][col]
    + `<a href="${issue}" target="_blank" rel="noopener">${["නිවැරදි කිරීමක් යෝජනා කරන්න", "திருத்தம் ஒன்றைப் பரிந்துரையுங்கள்"][col]}</a>`;
  document.querySelector("header.top")?.after(note);
  document.querySelectorAll("[data-tr]").forEach(el => { const k = el.dataset.tr; if (T[k]) el.innerHTML = T[k][col]; });
  const run = () => {
    translate(document.body);
    new MutationObserver(ms => {
      const seen = new Set();
      for (const m of ms) {
        const el = m.type === "characterData" ? m.target.parentElement : m.target;
        if (el && !seen.has(el)) { seen.add(el); translate(el); }
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  fetch(new URL("i18n-text.json", import.meta.url), { cache: "no-cache" }).then(r => r.ok ? r.json() : {}).catch(() => ({}))
    .then(j => { P = j.text || {}; addNames(j.names || []); run(); });
}
