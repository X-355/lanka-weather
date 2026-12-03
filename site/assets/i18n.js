// Sinhala and Tamil. Labels (tabs, headings, buttons, table headers, statuses, weather words) are translated wherever
// they appear, by matching whole text pieces against the table below, so live content is covered without changing
// each page. Safety messages are translated in full where they are written (tr()). Long technical explanations are
// still in English. Dates follow the chosen language through window.LOC.
// Translations were written for this site and should be checked by native speakers; corrections are welcome.

export const LANGS = { en: "English", si: "සිංහල", ta: "தமிழ்" };
export const LANG = (() => { try { const l = localStorage.getItem("lw-lang"); return LANGS[l] ? l : "en"; } catch { return "en"; } })();
window.LOC = LANG === "si" ? "si-LK" : LANG === "ta" ? "ta-LK" : "en-GB";
document.documentElement.lang = LANG === "en" ? "en" : LANG;

// English → [Sinhala, Tamil]
const D = {
  // shell
  "Sri Lanka Weather Lab": ["ශ්‍රී ලංකා කාලගුණ විද්‍යාගාරය", "இலங்கை வானிலை ஆய்வகம்"],
  "experimental": ["පරීක්ෂණාත්මක", "சோதனை நிலை"],
  "Forecast checker": ["අනාවැකි පරීක්ෂාව", "முன்னறிவிப்பு சரிபார்ப்பு"],
  "Weather": ["කාලගුණය", "வானிலை"],
  "Live sky": ["සජීවී අහස", "நேரடி வானம்"],
  "Rivers & reservoirs": ["ගංගා සහ ජලාශ", "ஆறுகள் மற்றும் நீர்த்தேக்கங்கள்"],
  "Around the island": ["දිවයින පුරා", "தீவு முழுவதும்"],
  "Earthquakes & tsunami": ["භූමිකම්පා සහ සුනාමි", "நிலநடுக்கம் மற்றும் சுனாமி"],
  "Monsoon & rainfall": ["මෝසම් සහ වර්ෂාපතනය", "பருவமழை மற்றும் மழைப்பொழிவு"],
  "Heavy-rain risk": ["අධික වැසි අවදානම", "கனமழை அபாயம்"],
  "Loading…": ["පූරණය වෙමින්…", "ஏற்றுகிறது…"], "Loading": ["පූරණය වෙමින්", "ஏற்றுகிறது"],
  "How the forecasts are made and tested": ["අනාවැකි සාදන සහ පරීක්ෂා කරන ආකාරය", "முன்னறிவிப்புகள் உருவாக்கப்பட்டு சோதிக்கப்படும் முறை"],
  "Back to the forecast": ["අනාවැකියට ආපසු", "முன்னறிவிப்புக்குத் திரும்பு"], "Use my location": ["මගේ ස්ථානය", "எனது இருப்பிடம்"],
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
  "Dry (under 1 mm)": ["වියළි (මි.මී. 1 ට අඩු)", "வறண்டது (1 மி.மீ.க்கும் குறைவு)"],
  "Landslide rain watch": ["නායයෑම් වැසි නිරීක්ෂණය", "நிலச்சரிவு மழைக் கண்காணிப்பு"],
  "Forecasts (mm)": ["අනාවැකි (මි.මී.)", "முன்னறிவிப்புகள் (மி.மீ.)"],
  "Highest": ["ඉහළම", "அதிகபட்சம்"],
  // weather tab
  "Place": ["ස්ථානය", "இடம்"],
  "📍 Use my location": ["📍 මගේ ස්ථානය", "📍 எனது இருப்பிடம்"],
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
  "Today": ["අද", "இன்று"], "Tomorrow": ["හෙට", "நாளை"], "today": ["අද", "இன்று"], "tomorrow": ["හෙට", "நாளை"],
  "Night": ["රාත්‍රිය", "இரவு"], "Morning": ["උදෑසන", "காலை"], "Afternoon": ["දහවල්", "மதியம்"], "Evening": ["සවස", "மாலை"],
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
  "Fine": ["සුදුසුයි", "நன்று"], "Take care": ["ප්‍රවේශම් වන්න", "கவனமாக இருங்கள்"], "Don't go out": ["මුහුදු යන්න එපා", "கடலுக்குச் செல்ல வேண்டாம்"],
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
  "▶ Play": ["▶ ධාවනය", "▶ இயக்கு"], "Pause": ["නවත්වන්න", "நிறுத்து"], "Play": ["ධාවනය", "இயக்கு"],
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
    "<b>මුහුදු යන්න එපා:</b> පැයට කි.මී. 60 හෝ ඊට වැඩි සුළං හමායාම්, හෝ මීටර් 2.5 හෝ ඊට වැඩි රළ. <b>ප්‍රවේශම් වන්න:</b> පැයට කි.මී. 50 හෝ ඊට වැඩි සුළං හමායාම්, හෝ මීටර් 1.5 හෝ ඊට වැඩි රළ. මෙය Open-Meteo සුළං සහ රළ අනාවැකි මත අපගේ සරල නීතියකි; මෙහි පරීක්ෂා කර නැත. කුණාටු පැය කිහිපයකින් ඇති විය හැක: <b>නිල මුහුදු අනාවැකි සහ අනතුරු ඇඟවීම් කාලගුණ විද්‍යා දෙපාර්තමේන්තුවෙනි</b> (<a href=\"https://www.meteo.gov.lk\">meteo.gov.lk</a>).",
    "<b>கடலுக்குச் செல்ல வேண்டாம்:</b> மணிக்கு 60 கி.மீ. அல்லது அதற்கு மேல் காற்று வீச்சு, அல்லது 2.5 மீ. அல்லது அதற்கு மேல் அலைகள். <b>கவனமாக இருங்கள்:</b> மணிக்கு 50 கி.மீ. அல்லது அதற்கு மேல் காற்று வீச்சு, அல்லது 1.5 மீ. அல்லது அதற்கு மேல் அலைகள். இது Open-Meteo காற்று, அலை முன்னறிவிப்புகளில் எங்கள் எளிய விதி; இங்கே சோதிக்கப்படவில்லை. புயல் சில மணி நேரத்தில் உருவாகலாம்: <b>அதிகாரப்பூர்வ கடல் முன்னறிவிப்புகளும் எச்சரிக்கைகளும் வளிமண்டலவியல் திணைக்களத்தினுடையவை</b> (<a href=\"https://www.meteo.gov.lk\">meteo.gov.lk</a>).",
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
  walk(document.body);
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === "characterData") text(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
