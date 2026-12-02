export interface ProvinceInfo {
  id: string;
  name_en: string;
  name_np: string;
  psc_url: string;
  districts: string[];
}

export const NEPAL_PROVINCES: ProvinceInfo[] = [
  {
    id: "koshi",
    name_en: "Koshi Province",
    name_np: "कोशी प्रदेश",
    psc_url: "https://psc.koshi.gov.np",
    districts: ["Morang", "Sunsari", "Jhapa", "Ilam", "Dhankuta", "Udayapur"],
  },
  {
    id: "madhesh",
    name_en: "Madhesh Province",
    name_np: "मधेश प्रदेश",
    psc_url: "https://ppsc.madhesh.gov.np",
    districts: ["Dhanusha", "Parsa", "Bara", "Saptari", "Siraha", "Mahottari"],
  },
  {
    id: "bagmati",
    name_en: "Bagmati Province",
    name_np: "बागमती प्रदेश",
    psc_url: "https://spsc.bagamati.gov.np",
    districts: ["Kathmandu", "Lalitpur", "Bhaktapur", "Makwanpur", "Chitwan", "Kavrepalanchok"],
  },
  {
    id: "gandaki",
    name_en: "Gandaki Province",
    name_np: "गण्डकी प्रदेश",
    psc_url: "https://ppsc.gandaki.gov.np",
    districts: ["Kaski", "Tanahun", "Gorkha", "Syangja", "Baglung", "Nawalpur"],
  },
  {
    id: "lumbini",
    name_en: "Lumbini Province",
    name_np: "लुम्बिनी प्रदेश",
    psc_url: "https://ppsc.lumbini.gov.np",
    districts: ["Rupandehi", "Banke", "Dang", "Kapilvastu", "Palpa", "Bardiya"],
  },
  {
    id: "karnali",
    name_en: "Karnali Province",
    name_np: "कर्णाली प्रदेश",
    psc_url: "https://ppsc.karnali.gov.np",
    districts: ["Surkhet", "Dailekh", "Jumla", "Salyan", "Rukum West"],
  },
  {
    id: "sudurpashchim",
    name_en: "Sudurpashchim Province",
    name_np: "सुदूरपश्चिम प्रदेश",
    psc_url: "https://ppsc.sudurpashchim.gov.np",
    districts: ["Kailali", "Kanchanpur", "Dadeldhura", "Doti", "Baitadi"],
  },
];

export const ALL_DISTRICTS: string[] = Array.from(
  new Set(NEPAL_PROVINCES.flatMap((p) => p.districts))
).sort();
