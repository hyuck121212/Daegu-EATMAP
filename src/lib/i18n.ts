import { useStore } from "./store";
import type { Attraction, Dataset, Lang, Menu, Restaurant, Zone } from "./types";

export type { Lang };
/** 한국어·영어는 직접 작성했고, 나머지는 AI로 번역해 화면에 그 사실을 표시한다. 메뉴명 번역은 공공데이터에 있는 영어·일본어·중국어만 쓴다. */
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" }, { id: "id", label: "Bahasa Indonesia" }, { id: "ko", label: "한국어" }, { id: "zh", label: "中文" }, { id: "ja", label: "日本語" }, { id: "vi", label: "Tiếng Việt" }, { id: "th", label: "ไทย" }, { id: "es", label: "Español" },
];

const D = {
  lang: ["언어", "Language"], welcome1: ["환영합니다!", "Hi !"], welcome2: ["", "Welcome"], welcomeSub: ["어떻게 불러드릴까요?", "What should we call you?"],
  nick: ["닉네임 (선택)", "Nickname (optional)"], from: ["출신 국가 (선택)", "Where are you from? (optional)"], signin: ["시작하기", "START"], signup: ["프로필 만들기", "Create profile"], noAccount: ["처음이신가요?", "First time here?"],
  haveAccount: ["이미 만드셨나요?", "Already have one?"], back: ["뒤로", "Back"], createAccount: ["새 프로필 만들기", "Create New Profile"], signupBtn: ["만들기", "CREATE"],
  localNote: ["체험용 로컬 프로필입니다. 서버 로그인이 아니며, 입력한 내용은 이 기기에만 저장됩니다. 비밀번호·전화번호·이메일은 받지 않습니다.", "This is a local demo profile, not a real account. What you type stays on this device. We never ask for a password, phone number or email."],
  selTitle1: ["음식 제약을", "Select Your"], selTitle2: ["선택해 주세요", "Food Restrictions"], done: ["완료", "Done"], selNote: ["해당하는 항목을 모두 고르면 맞춤 구역을 추천해 드려요", "Choose all that apply to personalize your restaurant recommendations"],
  c_halal: ["이슬람 (할랄)", "Islamic (halal)"], c_hindu: ["힌두교", "Hindu"], c_vegan: ["비건·채식", "Vegan"], c_allergy: ["알레르기", "Allergies"], c_spice: ["매운맛에 약함", "Low Spice Tolerance"], c_other: ["기타", "Others"],
  options: ["세부 설정", "Options"], halalLevel: ["어느 수준까지 괜찮으신가요?", "Which level works for you?"],
  hl_certified: ["할랄 인증 식당만", "Halal-certified only"], hl_certified_d: ["현재 대구에서 확인된 인증 식당 자료가 없습니다", "We found no certified restaurant on record in Daegu"],
  hl_self: ["자가 인증 이상", "Self-certified or above"], hl_self_d: ["무슬림 운영자·조리사가 할랄이라고 밝힌 곳", "Owner or cook is Muslim and declares the food halal"],
  hl_friendly: ["무슬림 친화 이상", "Muslim-friendly or above"], hl_friendly_d: ["할랄 메뉴가 일부 있음. 술이나 일반 고기를 함께 팔 수 있음", "Some halal menus. May also sell alcohol or non-halal meat"],
  hinduNote: ["소고기를 피하는 분을 위해, 채식 메뉴가 공식 자료로 확인된 곳만 추천합니다. 지키는 기준은 사람마다 다르므로 추가 조건은 '기타'에서 골라 주세요.", "To avoid beef, we only recommend places whose vegetarian dishes are documented. Practice differs from person to person, so add more under Others."],
  o_vegan: ["비건 (동물성 재료 모두 제외)", "Vegan (no animal products)"], o_vegetarian: ["채식 (달걀·유제품은 먹음)", "Vegetarian (eggs & dairy OK)"],
  allergyPick: ["피해야 할 재료를 모두 고르세요", "Pick every ingredient you must avoid"], allergyNote: ["이 앱은 식당의 알레르기 성분을 확인하지 못해 '안전'으로 추천하는 곳이 없습니다. 메뉴명으로 걸러 낸 '확인 필요' 목록만 보여 드립니다.", "We have not verified allergens at any restaurant, so none is recommended as safe. You will only see an 'ask first' list filtered by menu names."],
  spiceReq: ["안 매운 메뉴가 확인된 곳만 보기", "Only places with known mild dishes"], spiceReqNote: ["끄면 맵기를 모르는 식당도 절반 비중으로 포함합니다", "When off, places with unknown spiciness are included at half weight"],
  otherPick: ["추가로 피할 음식", "Anything else to avoid"], o_pork: ["돼지고기 제외", "No pork"], o_beef: ["소고기 제외", "No beef"], o_seafood: ["해산물 제외", "No seafood"], o_gluten: ["글루텐프리", "Gluten-free"], otherNote: ["고기·해산물은 메뉴명으로 추정합니다. 육수나 양념 속 재료는 알 수 없습니다.", "Meat and seafood are estimated from menu names. Broth and sauces may still contain them."],
  apply: ["적용", "Apply"], clear: ["선택 해제", "Clear"], matchNow: ["지금 조건에 맞는 식당", "Matching places"], askNow: ["확인 필요", "ask first"], places: ["곳", ""], noneSelected: ["고르지 않으면 모든 식당을 보여 드립니다", "Skip to see every restaurant"],
  selDone: ["선택 완료", "Selection Completed"], selDoneSub: ["음식 제약을 저장했습니다", "Your food restrictions have been saved"],
  home: ["홈", "Home"], map: ["지도", "Map"], spots: ["장소", "Spots"], mypage: ["마이페이지", "My page"], visited: ["방문", "Visited"], saved: ["저장", "Saved"],
  prev: ["이전", "Previous"], next: ["다음", "Next"], loadingMap: ["지도를 불러오는 중...", "Loading Your Map..."], loading: ["불러오는 중...", "Loading..."],
  best: ["추천 1순위", "Best zone"], alt: ["비교 구역", "Alternative"], start: ["출발", "From"], radius: ["범위", "Within"], all: ["대구 전체", "All Daegu"], myLocation: ["내 위치", "My location"],
  geoDenied: ["위치 권한이 없어 출발점을 그대로 둡니다. 목록에서 출발점을 골라 주세요.", "Location is off, so your starting point stays the same. Pick one from the list."], geoOutside: ["지금 대구 밖에 계세요. 출발점을 동성로로 둡니다.", "You are outside Daegu. Starting from Dongseongno."],
  showAll: ["모든 구역", "All zones"], showTop: ["상위 3곳만", "Top 3 only"], recenter: ["추천 구역으로", "Back to best"], why: ["왜 이 구역인가요?", "Why this zone?"], matched: ["조건 충족", "Match"], askTab: ["확인 필요", "Ask first"],
  p_count: ["조건에 맞는 식당 수", "Matching restaurants"], p_distance: ["출발점과의 거리", "Distance from start"], p_rating: ["평점 (리뷰 수 보정)", "Rating (adjusted)"], p_diversity: ["음식 종류", "Food variety"], p_foreign: ["외국인 응대", "Foreigner support"],
  weight: ["비중", "weight"], straight: ["직선거리", "straight line"], noRating: ["평점 자료 없음 · 중립값 사용", "No rating data, neutral value used"], ratingInfo: ["리뷰", "reviews"], foreignInfo: ["곳에서 응대 가능 확인", "confirmed"], kinds: ["종류", "kinds"],
  scoreNote: ["비중은 기획 때 정한 값이며 실제 방문 결과로 검증한 값이 아닙니다.", "Weights are the original design values, not tuned on real visits."], counted: ["점수 반영", "counted as"], halfWeight: ["맵기를 모르는 식당은 절반으로 셉니다", "Places with unknown spiciness count half"],
  emptyZone: ["조건을 모두 확인한 식당이 없습니다", "No verified match"], emptyZoneD: ["조건을 임의로 낮추지 않습니다. 직접 조건을 바꾸거나, 매장에 물어볼 수 있는 '확인 필요' 목록을 살펴보세요.", "We never relax your restrictions for you. Edit them yourself, or browse places you can ask first."],
  editRes: ["제약 수정", "Edit Restrictions"], seeAsk: ["확인 필요 식당 보기", "See ask-first places"], widen: ["대구 전체 보기", "See all Daegu"], outOfRange: ["범위 밖에 맞는 구역이 더 있어요", "More zones beyond this range"],
  offlineMap: ["간이 지도 사용 중", "Simple map in use"], mapFail: ["지도를 표시할 수 없어 목록으로 보여 드립니다", "The map can't be shown here, so here is the list"], zoneList: ["구역 목록", "Zone list"],
  save: ["식당 저장", "Save Restaurant"], savedBtn: ["저장됨", "Saved"], visit: ["방문 표시", "Mark as Visited"], visitedBtn: ["방문함", "Visited"], savePlace: ["장소 저장", "Save Place"], savedTitle: ["식당을 저장했습니다", "Restaurant Saved"], savedSub: ["저장 메뉴에서 볼 수 있어요", "You can find it in saved menu"],
  nearby: ["주변 둘러보기", "Places Nearby"], noThanks: ["괜찮아요", "No thanks"], viewMore: ["더 보기", "View more"], menu: ["메뉴", "Menu"], noMenu: ["공개된 메뉴 자료가 없습니다", "No public menu data"], priceUnknown: ["가격 미확인", "price unknown"], won: ["원", " won"],
  menuNote: ["2021~2026년 공공데이터 기준이라 지금 가격·메뉴와 다를 수 있습니다", "From 2021-2026 public data. Prices and dishes may have changed"], okMenu: ["선택한 조건에 맞는 메뉴(이름 기준)", "Fits your choices (by name)"], onlyOk: ["맞는 메뉴만", "Matching only"], more: ["더 보기", "Show more"],
  dietInfo: ["음식 제약 확인", "Dietary check"], met: ["확인됨", "Verified"], reported: ["보고됨", "Reported"], estimated: ["이름으로 추정", "Estimated"], ask: ["확인 필요", "Ask first"], unknown: ["정보 없음", "No info"], not_met: ["맞지 않음", "Not suitable"], noPrefs: ["선택한 음식 제약이 없습니다", "No food restrictions selected"],
  safety: ["자료로 확인한 내용이며 식사 안전을 보장하지 않습니다. 재료와 교차 오염은 매장에 직접 확인하세요.", "Based on records, not a safety guarantee. Please ask the restaurant about ingredients and cross-contamination."], source: ["출처", "Source"], checked: ["확인일", "checked"], asOf: ["기준", "as of"],
  staffCard: ["직원에게 보여주기", "Show to staff"], staffHint: ["이 화면을 직원에게 보여주세요", "Show this screen to the staff"], close: ["닫기", "Close"], call: ["전화하기", "Call"], openMap: ["길찾기 (카카오맵)", "Directions (KakaoMap)"], hours: ["영업시간", "Hours"], closed: ["휴무", "Closed"], seats: ["좌석", "Seats"],
  operating: ["영업 확인", "Listed as operating"], roman: ["영문 표기는 소리 나는 대로 옮긴 이름입니다", "English name is a romanization"], noRatingShort: ["평점 없음", "No rating"], ratingSrc: ["달서구 공개 리뷰", "Dalseo-gu open reviews"], myReview: ["내 후기", "My review"],
  restaurants: ["음식점", "Restaurants"], attractions: ["관광지", "Attractions"], search: ["이름·메뉴·동네 검색", "Search name, menu or area"], includeAsk: ["확인 필요 포함", "Include ask-first"], results: ["곳", " places"], noResult: ["결과가 없습니다", "Nothing found"],
  searchAll: ["대구 전체 음식점 이름으로 찾기", "Search every restaurant in Daegu by name"], baseNote: ["상호·주소만 확인된 곳입니다. 식단·메뉴 정보가 없어 추천에는 쓰지 않습니다.", "Name and address only. Not used in recommendations because dietary and menu data are missing."], baseFail: ["전체 목록을 불러오지 못했습니다", "Could not load the full list"],
  emptyVisited: ["아직 방문한 식당이 없습니다", "No visited restaurant"], emptySaved: ["아직 저장한 곳이 없습니다", "Nothing saved yet"], explore: ["지도에서 찾아보기", "Explore the map"], remove: ["삭제", "Remove"], removeQ: ["삭제할까요?", "Remove this?"], cancel: ["취소", "Cancel"], writeReview: ["후기 쓰기", "Write review"], editReview: ["후기 수정", "Edit review"],
  review: ["후기", "Review"], safeQ: ["나에게 맞는 식사였나요?", "Was it safe for you?"], yes: ["예", "Yes"], no: ["아니요", "No"], dietQ: ["관련된 식단 조건", "Dietary Conditions"], ateQ: ["무엇을 드셨나요?", "What did you eat?"], comments: ["더 남기고 싶은 말", "Additional comments"], submit: ["저장", "Submit"], needStars: ["별점을 골라 주세요", "Please choose a star rating"], stars: ["점", " stars"],
  reviewNote: ["내 기기에만 저장되는 개인 기록입니다. 공식 인증이나 식당 정보를 바꾸지 않습니다.", "A private note on this device. It never changes the official dietary status."], reviewSaved: ["후기를 저장했습니다", "Review saved"], myReviews: ["내 후기", "My Reviews"],
  resTitle: ["음식 제약", "Food Restrictions"], recent: ["최근 본 식당", "Recently Viewed"], none: ["없음", "None"], settings: ["설정", "Settings"], offlineToggle: ["간이 지도만 사용", "Use simple map only"], offlineToggleD: ["외부 지도 서버에 연결하지 않습니다", "Never contacts the online map server"], about: ["데이터와 추천 방식", "Data & method"], wipe: ["내 기록 모두 삭제", "Delete all my data"], wipeQ: ["저장·방문·후기·설정을 모두 지울까요? 되돌릴 수 없습니다.", "Delete saved, visited, reviews and settings? This cannot be undone."], guest: ["여행자", "Traveler"], editProfile: ["프로필 수정", "Edit profile"],
  dataError: ["데이터를 불러오지 못했습니다", "Could not load the data"], retry: ["다시 시도", "Try again"], notFound: ["정보를 찾을 수 없습니다", "We couldn't find this place"], goHome: ["홈으로", "Go home"], storageFail: ["브라우저 설정 때문에 기록을 저장할 수 없습니다", "Your browser blocked saving on this device"],
  nearFood: ["주변의 조건에 맞는 식당", "Matching restaurants nearby"], descKo: ["", "Description is available in Korean only"], website: ["홈페이지", "Website"], prayerNote: ["한국관광공사 안내서(2021년 12월 기준)에 실린 기도 장소입니다. 방문 전 운영 여부를 확인하세요.", "Listed in the Korea Tourism Organization guide (as of Dec 2021). Check before you visit."],
  // ── 회원 ──
  authSub: ["계속하려면 정보를 입력해 주세요", "Please enter your details to continue"], email: ["이메일", "Email Address"], password: ["비밀번호", "Password"], pwNew: ["비밀번호 (8자 이상)", "Password (at least 8 characters)"], loginBtn: ["로그인", "SIGN IN"],
  noAcc: ["아직 계정이 없으신가요?", "Don't have an account?"], signUpLink: ["회원가입", "Sign Up"], haveAcc: ["이미 계정이 있으신가요?", "Already have an account?"], signInLink: ["로그인", "Sign In"], newAccount: ["새 계정 만들기", "Create New Account"], signUpBtn: ["가입하기", "SIGN UP"], name: ["이름", "Name"],
  guestGo: ["로그인 없이 둘러보기", "Continue without an account"], consent: ["이메일, 이름, 저장·방문·후기 기록을 이 앱의 서버에 저장하는 데 동의합니다 (필수)", "I agree to store my email, name, saved and visited places and reviews on this app's server (required)"],
  consentDiet: ["음식 제약도 저장해 다른 기기에서 쓰기 (선택). 종교나 건강을 짐작하게 할 수 있는 정보입니다", "Also store my food restrictions so I can use them on other devices (optional). They may hint at my religion or health"],
  pwNote: ["비밀번호는 알아볼 수 없게 바꿔 저장합니다. 비밀번호를 잊으면 되찾을 수 없으니 기억해 주세요.", "Your password is stored only as a one-way hash. There is no way to recover it, so please remember it."],
  e_bad_login: ["이메일 또는 비밀번호가 맞지 않습니다", "Wrong email or password"], e_email_taken: ["이미 가입된 이메일입니다", "This email already has an account"], e_bad_email: ["이메일 주소를 확인해 주세요", "Please check the email address"], e_weak_password: ["비밀번호는 8자 이상으로 정해 주세요", "Use at least 8 characters for the password"], e_bad_name: ["이름을 입력해 주세요", "Please enter your name"], e_consent_required: ["필수 항목에 동의해 주세요", "Please agree to the required item"],
  e_too_many: ["시도가 너무 많습니다. 15분 뒤에 다시 해 주세요", "Too many attempts. Please try again in 15 minutes"], e_bad_password: ["현재 비밀번호가 맞지 않습니다", "The current password is wrong"], e_offline: ["서버에 연결할 수 없습니다. 연결을 확인해 주세요", "Can't reach the server. Please check your connection"], e_other: ["처리하지 못했습니다. 다시 시도해 주세요", "Something went wrong. Please try again"],
  account: ["계정", "Account"], syncOk: ["서버에 저장됨", "Saved to the server"], syncBusy: ["저장하는 중...", "Saving..."], syncOff: ["연결이 끊겨 기기에 보관 중입니다. 다시 연결되면 저장합니다", "Offline. Kept on this device until the connection returns"], dietSync: ["음식 제약도 서버에 저장", "Store my food restrictions on the server"], dietSyncD: ["끄면 서버에 있는 정보도 지웁니다", "Turning this off also deletes them from the server"],
  changePw: ["비밀번호 변경", "Change password"], curPw: ["현재 비밀번호", "Current password"], nextPw: ["새 비밀번호 (8자 이상)", "New password (at least 8 characters)"], pwChanged: ["비밀번호를 바꿨습니다. 다른 기기에서는 로그아웃됩니다", "Password changed. Other devices are signed out"], logout: ["로그아웃", "Sign out"], delAcc: ["회원 탈퇴", "Delete account"], delAccQ: ["계정과 서버에 저장된 모든 기록을 지웁니다. 되돌릴 수 없습니다.", "This deletes your account and everything stored on the server. It cannot be undone."], loginPrompt: ["로그인하면 다른 기기에서도 기록을 볼 수 있어요", "Sign in to see your records on other devices"], saveBtn: ["저장", "Save"],
  shareReview: ["이름과 함께 다른 여행자에게도 보여주기", "Show this to other travelers with my name"], reviewNoteSrv: ["계정에 저장됩니다. 공개를 고르지 않으면 나만 볼 수 있고, 공식 식단 정보는 바뀌지 않습니다.", "Stored in your account. Only you can see it unless you share it. It never changes the official dietary status."],
  travelerReviews: ["여행자 후기", "Traveler reviews"], travelerNote: ["이용자가 쓴 개인 의견입니다. 확인된 식단 정보가 아니며 추천 점수에 넣지 않습니다.", "Personal opinions from users. Not verified dietary information, and not used in recommendations."], noTraveler: ["아직 공개된 후기가 없습니다", "No shared reviews yet"], suited: ["식단에 맞았음", "Suited their diet"], unsuited: ["식단에 맞지 않았음", "Did not suit their diet"],
  offNone: ["없음", "None listed"], offHoliday: ["명절", "Seollal and Chuseok holidays"], offVaries: ["수시", "Varies"], offWeeks: ["매달 {n}주 {d}", "{d} (weeks {n} of the month)"],
  pastScheme: ["2021년에 끝난 분류", "scheme ended in 2021"], allergenTable: ["{x} 공식 알레르기 표", "{x} official allergen table"], allergenNote: ["브랜드가 공개한 표입니다. 표에 없는 재료도 같은 조리 기구에서 섞일 수 있으니 매장에 확인하세요.", "Published by the brand. Ingredients not listed may still be mixed in through shared equipment, so ask the store."],
  // ── 안내 ──
  aiTranslated: ["", ""], rankH: ["추천 방식", "How zones are ranked"], rankP: ["먼저 고른 조건을 모두 충족하는 식당만 남기고, 그 식당이 모인 구역에 점수를 매깁니다. 확인되지 않은 식당은 점수에 넣지 않습니다.", "We first keep only restaurants that meet every restriction you chose, then score the zones where they cluster. Unverified places never count."],
  dataH: ["사용한 데이터", "Data in this app"], dataP: ["대구 음식점 {total}곳의 상호·주소와, 메뉴·지정·식단 근거가 있는 {detail}곳의 상세 정보를 담았습니다. {date} 기준으로 정리했습니다.", "Names and addresses of {total} restaurants in Daegu, with details for {detail} that have menus, official listings or dietary records. Built {date}."],
  privacyH: ["개인정보", "Privacy"], privacyLocal: ["음식 제약, 위치, 저장 기록은 이 기기에만 저장합니다.", "Your restrictions, location and history stay on this device."], privacyServer: ["로그인하면 이름, 이메일, 저장·방문·후기 기록을 서버에 저장합니다. 음식 제약은 따로 동의한 경우에만 저장하고, 위치는 저장하지 않습니다. 마이페이지에서 언제든 탈퇴하고 모두 지울 수 있습니다.", "When you sign in, your name, email, saved and visited places and reviews are stored on the server. Food restrictions are stored only if you agree separately, and your location is never stored. You can delete your account and all of it in My page at any time."],
  privacyMap: ["온라인 지도를 쓰면 보고 있는 지역의 지도 조각을 OpenFreeMap 서버에 요청합니다. 원하지 않으면 마이페이지에서 간이 지도만 쓰도록 바꿀 수 있습니다.", "The online map requests tiles for the area you view from OpenFreeMap. You can switch to the simple map in My page."],
} satisfies Record<string, [string, string]>;
export type Key = keyof typeof D;

const NOTES: Record<string, [string, string]> = {
  "halal.halal_certified": ["할랄 인증 식당", "Halal-certified"], "halal.self_certified": ["자가 인증: 운영자가 할랄이라고 밝힌 식당", "Self-certified: declared halal by the owner"], "halal.muslim_friendly": ["무슬림 친화: 할랄 메뉴 일부 제공. 할랄 인증은 아닙니다", "Muslim-friendly: some halal menus. Not a halal certification"],
  "halal.lower": ["선택한 수준보다 낮은 분류의 근거만 있습니다", "Only evidence of a lower level than you chose"], "halal.past": ["2021년에 끝난 한국관광공사 분류에만 있습니다. 지금도 같은지 매장에 확인하세요", "Listed only in a Korea Tourism Organization scheme that ended in 2021. Ask if it still applies"], "halal.pork_free": ["돼지고기를 쓰지 않는 식당일 뿐, 할랄 고기인지 확인되지 않았습니다", "Pork-free only. Whether the meat is halal is not confirmed"], "halal.reported": ["공공데이터에 할랄 표시가 하나 있으나 뒷받침 자료가 없습니다", "One dataset flags halal food, with nothing to back it up"], "halal.no": ["할랄 메뉴가 없다고 기록되어 있습니다", "Recorded as not serving halal food"],
  "vegan.menu": ["비건 메뉴가 있습니다 (전 메뉴가 비건이라는 뜻은 아닙니다)", "Has vegan dishes (not necessarily the whole menu)"], "vegan.vegetarian_only": ["채식 메뉴는 있지만 비건인지 확인되지 않았습니다", "Has vegetarian dishes, but vegan is not confirmed"], "vegetarian.menu": ["채식 메뉴가 있습니다", "Has vegetarian dishes"], "vegetarian.no": ["채식 메뉴가 없다고 기록되어 있습니다", "Recorded as having no vegetarian dishes"],
  "hindu.menu": ["소고기가 없는 채식 메뉴를 고를 수 있습니다", "Beef-free vegetarian dishes are available"], "hindu.indian": ["인도 음식점이지만 채식·소고기 없는 메뉴는 확인되지 않았습니다", "Indian restaurant, but beef-free dishes are not confirmed"], single_lead: ["단서가 하나뿐이라 확인이 필요합니다", "Only one lead. Please confirm"], no_info: ["확인할 수 있는 자료가 없습니다", "No information found"],
  "allergy.all": ["확인된 메뉴 이름에 모두 이 재료가 들어 있습니다", "Every known dish seems to contain it"], "allergy.ask": ["이름에 이 재료가 없는 메뉴가 있습니다. 성분은 확인되지 않았습니다", "Some dishes don't mention it. Ingredients are not verified"], "pref.proof": ["공식 식단 자료로 확인했습니다", "Confirmed by official dietary records"], "pref.menu": ["메뉴 이름으로 보아 맞는 메뉴가 있습니다", "Suitable dishes judging by menu names"], "pref.none": ["맞는 메뉴를 찾지 못했습니다", "No suitable dish found"], "pref.not_same_menu": ["모든 조건을 함께 만족하는 메뉴가 부족합니다", "Too few dishes satisfy everything at once"], "spice.unknown": ["맵기를 알 수 없습니다. 덜 맵게 되는지 물어보세요", "Spiciness unknown. Ask if they can make it mild"],
};
const LABEL: Record<string, [string, string]> = {
  halal: ["할랄", "Halal"], hindu: ["힌두·채식", "Hindu · vegetarian"], vegan: ["비건", "Vegan"], vegetarian: ["채식", "Vegetarian"], gluten_free: ["글루텐프리", "Gluten-free"], low_spice: ["덜 매움", "Low spice"], no_pork: ["돼지고기 제외", "No pork"], no_beef: ["소고기 제외", "No beef"], no_seafood: ["해산물 제외", "No seafood"], allergy: ["알레르기", "Allergies"], allergy_to: ["{x} 제외", "{x} allergy"],
  egg: ["달걀", "Egg"], milk: ["우유", "Milk"], wheat: ["밀", "Wheat"], buckwheat: ["메밀", "Buckwheat"], peanut: ["땅콩", "Peanut"], soy: ["대두", "Soy"], nuts: ["견과류", "Tree nuts"], shrimp: ["새우", "Shrimp"], crab: ["게", "Crab"], shellfish: ["조개류", "Shellfish"], squid: ["오징어", "Squid"], fish: ["생선", "Fish"], pork: ["돼지고기", "Pork"], beef: ["소고기", "Beef"], poultry: ["닭·오리", "Poultry"], spicy: ["매움", "Spicy"], mild: ["안 매움", "Mild"], alcohol: ["술", "Alcohol"],
  korean: ["한식", "Korean"], bbq: ["고기구이", "Korean BBQ"], chicken: ["닭요리", "Chicken"], noodle: ["면요리", "Noodles"], soup: ["국·탕", "Soup & Stew"], seafood: ["해산물", "Seafood"], snack: ["분식", "Snacks"], cafe: ["카페", "Cafe"], bakery: ["베이커리", "Bakery"], western: ["양식", "Western"], chinese: ["중식", "Chinese"], japanese: ["일식", "Japanese"], asian: ["아시아 음식", "Asian"], pub: ["주점", "Pub"],
  good_price: ["착한가격업소", "Good-price shop"], hygiene: ["위생등급 지정", "Hygiene grade"], junggu_matzip: ["중구 맛집", "Jung-gu pick"], donggu_matzip: ["동구 맛집", "Dong-gu pick"], dalseo_matna: ["달서맛나", "Dalseo pick"], model: ["모범음식점", "Model restaurant"], tour_restaurant: ["관광식당", "Tourist restaurant"], travel_shop: ["대구 여행상점", "Daegu travel shop"], safe: ["안심식당", "Ansim (hygiene mark)"], century: ["백년가게", "Long-standing shop"],
  survey: ["외국인 응대 가능", "Foreigners welcome"], survey0: ["외국인 응대 불가로 조사됨", "No foreigner support (survey)"], lang: ["외국어 가능", "Speaks"], kto_guide: ["관광공사 안내서 수록", "In KTO guide"],
  market: ["시장", "Market"], culture: ["문화·전시", "Culture"], street: ["거리·마을", "Street"], theme: ["체험·놀이", "Activity"], heritage: ["역사", "Heritage"], nature: ["자연·공원", "Nature"], prayer: ["기도 장소", "Prayer place"],
  halal_certified: ["할랄 인증", "Halal certified"], self_certified: ["자가 인증", "Self-certified"], muslim_friendly: ["무슬림 친화", "Muslim-friendly"], pork_free: ["돼지고기 미사용", "Pork-free"], halal_menu_reported: ["할랄 메뉴 표시", "Halal menu flag"], vegan_options: ["비건 메뉴", "Vegan dishes"], vegetarian_options: ["채식 메뉴", "Vegetarian dishes"], gluten_free_options: ["글루텐프리 메뉴", "Gluten-free dishes"], halal_meat: ["할랄 고기", "Halal meat"], muslim_welcome: ["무슬림 환영", "Muslim welcome"], vegan_restaurant: ["비건 식당", "Vegan restaurant"], vegetarian_restaurant: ["채식 식당", "Vegetarian restaurant"],
};
const FOREIGN_LANG: Record<string, string> = { 영어: "English", 중국어: "Chinese", 일본어: "Japanese", 스페인어: "Spanish", 베트남어: "Vietnamese", 러시아어: "Russian", 프랑스어: "French", 독일어: "German", 태국어: "Thai" };

/** 언어 파일: 화면 문구(t), 이름표(label), 판정 설명(note). 빠진 항목은 영어로 보여준다. */
export interface Pack { t: Partial<Record<Key, string>>; label: Record<string, string>; note: Record<string, string> }
const packs: Partial<Record<Lang, Pack>> = {}, files = import.meta.glob<{ default: Pack }>("./locales/*.json");
export async function loadLocale(l: Lang) { if (l === "ko" || l === "en" || packs[l]) return; try { packs[l] = (await files[`./locales/${l}.json`]()).default; } catch { /* 받지 못하면 영어로 보여준다 */ } }
/** 번역가와 검사 스크립트가 쓰는 영어 원문 */
export const SOURCE = { t: D, label: LABEL, note: NOTES } as const;

export const isKo = (l: Lang) => l === "ko";
const pick = (v: [string, string] | undefined, l: Lang, x: string | undefined, fb = "") => (v ? (l === "ko" ? v[0] : x || v[1]) : fb);
export const tr = (k: Key, l: Lang) => pick(D[k], l, packs[l]?.t[k]);
const one = (k: string, l: Lang) => pick(LABEL[k], l, packs[l]?.label[k], k);
export const label = (k: string, l: Lang) => (k.startsWith("allergy:") ? one("allergy_to", l).replace("{x}", one(k.slice(8), l)) : one(k, l));
export const noteText = (k: string, l: Lang) => pick(NOTES[k], l, packs[l]?.note[k], k);
export const foreignLangs = (x: string[], l: Lang) => x.map((v) => (isKo(l) ? v : FOREIGN_LANG[v] ?? v)).join(", ");
export const rName = (r: Pick<Restaurant, "n" | "en">, l: Lang) => (isKo(l) ? r.n : r.en);
export const zName = (z: Pick<Zone | Attraction, "ko" | "en">, l: Lang) => (isKo(l) ? z.ko : z.en);
export const attCat = label;
/** 번역 배열은 [en, ja, zh, 한식진흥원 800선 여부] */
export const menuName = (m: Menu, l: Lang, i18n: Dataset["menuI18n"]) => (isKo(l) || m[3] < 0 ? "" : (i18n[m[3]]?.[l === "ja" ? 1 : l === "zh" ? 2 : 0] as string) || (i18n[m[3]]?.[0] as string) || "");

export function useT() {
  const lang = useStore((s) => s.lang);
  return { lang, ko: isKo(lang), t: (k: Key) => tr(k, lang), L: (k: string) => label(k, lang), N: (k: string) => noteText(k, lang) };
}
