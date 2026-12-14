import { PUNE_TALUKAS, TalukaDefinition, getTalukaOrRegion } from './puneDistrictData';
import { ExperiencePlace } from './types';

export interface TalukaVideoMetadata {
  available: boolean;
  titleEn: string;
  titleMr: string;
  descriptionEn: string;
  descriptionMr: string;
  videoUrl?: string;
  creatorAttribution?: string;
  licenseNote?: string;
}

export interface TalukaGeographicalProfile {
  importantTownsEn: string[];
  importantTownsMr: string[];
  culturalIdentityEn: string;
  culturalIdentityMr: string;
  naturalLandscapeEn: string;
  naturalLandscapeMr: string;
  rivers: string[];
  mountainRanges: string[];
  lakesAndDams: string[];
  forestAreas: string[];
  signatureSlug?: string;
  video: TalukaVideoMetadata;
}

const TALUKA_GEO_PROFILES: Record<string, TalukaGeographicalProfile> = {
  'pune-city': {
    importantTownsEn: ['Kasba Peth', 'Shaniwar Peth', 'Shivajinagar', 'Deccan Gymkhana', 'Kothrud'],
    importantTownsMr: ['कसबा पेठ', 'शनिवार पेठ', 'शिवाजीनगर', 'डेक्कन जिमखाना', 'कोथरूड'],
    culturalIdentityEn: 'Seat of the Maratha Empire Peshwas, classical Ganeshotsav traditions, Marathi literature, and heritage peths.',
    culturalIdentityMr: 'मराठा साम्राज्यातील पेशव्यांचे केंद्र, सार्वजनिक गणेशोत्सव परंपरा, मराठी साहित्य आणि ऐतिहासिक पेठा.',
    naturalLandscapeEn: 'Confluence plains of the Mula and Mutha rivers framed by Vetal Tekdi, Parvati Hill, and Taljai uplands.',
    naturalLandscapeMr: 'मुळा आणि मुठा नद्यांच्या संगमावरील सखल प्रदेश तसेच वेताळ टेकडी, पर्वती आणि तळजाई टेकड्या.',
    rivers: ['Mula River', 'Mutha River', 'Mula-Mutha Confluence'],
    mountainRanges: ['Vetal Tekdi', 'Parvati Hill', 'Chaturshringi Ridge'],
    lakesAndDams: ['Pashan Lake', 'Katraj Lake'],
    forestAreas: ['Vetal Tekdi Urban Forest', 'Taljai Forest Reserve', 'Pachgaon Parvati Van Vihar'],
    signatureSlug: 'shaniwar-wada',
    video: {
      available: false,
      titleEn: 'Stories of Pune City — From Kasba Peth to Shaniwar Wada',
      titleMr: 'पुणे शहराच्या कथा — कसबा पेठ ते शनिवार वाडा',
      descriptionEn: 'Historical documentary showcase covering Peshwa architecture, ancient rock-cut Pataleshwar caves, and the cultural heart of Pune.',
      descriptionMr: 'पेशवेकालीन वास्तुकला, प्राचीन पाताळेश्वर लेणी आणि पुण्याच्या सांस्कृतिक वारशावर आधारित माहितीपट.',
    },
  },
  haveli: {
    importantTownsEn: ['Khadakwasla', 'Donje', 'Loni Kalbhor', 'Wagholi', 'Uruli Kanchan'],
    importantTownsMr: ['खडकवासला', 'डोणजे', 'लोणी काळभोर', 'वाघोली', 'उरुळी कांचन'],
    culturalIdentityEn: 'Maratha military heritage anchored by Tanaji Malusare’s heroic Sinhagad campaign and vibrant rural-urban culture.',
    culturalIdentityMr: 'नरवीर तानाजी मालुसरे यांच्या शौर्याची साक्ष देणारा सिंहगड किल्ला आणि समृद्ध सांस्कृतिक परंपरा.',
    naturalLandscapeEn: 'Sahyadri eastern spurs rising sharply to Sinhagad plateau (1,312 m) beside Khadakwasla backwaters.',
    naturalLandscapeMr: 'खडकवासला जलाशयाशेजारी उंचच उंच उभे असलेले सह्याद्रीचे कडे आणि १,३१२ मीटर उंचीचे सिंहगड पठार.',
    rivers: ['Mutha River', 'Mula-Mutha River'],
    mountainRanges: ['Sinhagad–Bhuleshwar Range', 'Katraj Ghat'],
    lakesAndDams: ['Khadakwasla Dam', 'Mastani Lake'],
    forestAreas: ['Sinhagad Reserved Forest', 'Katraj Ghat Forest'],
    signatureSlug: 'sinhagad-fort',
    video: {
      available: false,
      titleEn: 'Stories of Haveli — Bastions of Sinhagad & Khadakwasla',
      titleMr: 'हवेलीच्या कथा — सिंहगडचे बुरुज आणि खडकवासला',
      descriptionEn: 'Explore the 1670 battle of Kondhana, Kalyan Darwaza fortifications, and the Mutha valley watershed.',
      descriptionMr: '१६७० मधील कोंढाणा मोहीम, कल्याण दरवाजा आणि मुठा खोऱ्यातील निसर्गसौंदर्याची माहिती.',
    },
  },
  pcmc: {
    importantTownsEn: ['Pimpri', 'Chinchwad', 'Nigdi', 'Akurdi', 'Bhosari'],
    importantTownsMr: ['पिंपरी', 'चिंचवड', 'निगडी', 'आकुर्डी', 'भोसरी'],
    culturalIdentityEn: 'Devotional legacy of Saint Moraya Gosavi alongside modern industrial and civic innovation.',
    culturalIdentityMr: 'संत मोरया गोसावी यांचा भक्तिवारसा आणि आधुनिक उद्योगनगरीची ओळख.',
    naturalLandscapeEn: 'Gentle Deccan plateau traversed by the Pavana and Indrayani river corridors.',
    naturalLandscapeMr: 'पवना आणि इंद्रायणी नद्यांच्या खोऱ्यातील पठारी प्रदेश.',
    rivers: ['Pavana River', 'Indrayani River', 'Mula River'],
    mountainRanges: ['Durga Tekdi'],
    lakesAndDams: ['Bird Valley Lake'],
    forestAreas: ['Durga Tekdi Eco Park'],
    video: {
      available: false,
      titleEn: 'Stories of Pimpri-Chinchwad — Pavana Banks & Moraya Gosavi',
      titleMr: 'पिंपरी-चिंचवडच्या कथा — पवना तीर आणि मोरया गोसावी',
      descriptionEn: 'Cultural heritage of Chinchwad Gaon, Bhosari historic mounds, and urban green spaces along the Pavana.',
      descriptionMr: 'चिंचवड गावाचा सांस्कृतिक वारसा आणि पवना नदीकाठच्या ठिकाणांची सफर.',
    },
  },
  maval: {
    importantTownsEn: ['Lonavala', 'Khandala', 'Talegaon Dabhade', 'Vadgaon Maval', 'Kamshet'],
    importantTownsMr: ['लोणावळा', 'खंडाळा', 'तळेगाव दाभाडे', 'वडगाव मावळ', 'कामशेत'],
    culturalIdentityEn: 'Heartland of the Mavalas who formed Chhatrapati Shivaji Maharaj’s core infantry, plus 2nd-century BCE Buddhist rock-cut caves.',
    culturalIdentityMr: 'छत्रपती शिवाजी महाराजांच्या मावळ्यांची कर्मभूमी आणि प्राचीन कार्ला-भाजे बौद्ध लेणी.',
    naturalLandscapeEn: 'Lush Western Ghats escarpment, misty monsoon valleys, basalt mesas, and major hill-station passes.',
    naturalLandscapeMr: 'सह्याद्रीचे घनदाट डोंगरकडे, धबधबे, दऱ्या आणि पावसाळी निसर्गसौंदर्य.',
    rivers: ['Indrayani River', 'Pavana River', 'Kundalika Headwaters'],
    mountainRanges: ['Sahyadri Main Ridge', 'Bhor Ghat', 'Lohagad–Visapur Spur'],
    lakesAndDams: ['Pavana Dam', 'Bhushi Dam', 'Lonavala Lake', 'Tungarli Lake'],
    forestAreas: ['Khandala Ghat Forest', 'Lohagad–Visapur Reserve Forest'],
    signatureSlug: 'lohagad-fort',
    video: {
      available: false,
      titleEn: 'Stories of Maval — Forts, Caves & Monsoon Valleys',
      titleMr: 'मावळच्या कथा — गडकिल्ले, लेणी आणि सह्याद्रीच्या दऱ्या',
      descriptionEn: 'Journey across Lohagad, Visapur, Karla Chaitya caves, and the Indrayani river valley.',
      descriptionMr: 'लोहगड, विसापूर, कार्ला लेणी आणि इंद्रायणी खोऱ्यातील ऐतिहासिक प्रवास.',
    },
  },
  mulshi: {
    importantTownsEn: ['Paud', 'Pirangut', 'Tamhini', 'Lavasa', 'Bhugaon'],
    importantTownsMr: ['पौड', 'पिरंगुट', 'ताम्हिणी', 'लवासा', 'भुगाव'],
    culturalIdentityEn: 'Historic hill-pass communities guarding the Sahyadri routes linking Pune to the Konkan coast.',
    culturalIdentityMr: 'पुणे आणि कोकणाला जोडणाऱ्या सह्याद्रीतील घाटवाटांची ऐतिहासिक परंपरा.',
    naturalLandscapeEn: 'Deep Sahyadri valleys, Tamhini rain-forest ghats, cascading waterfalls, and expansive dam reservoirs.',
    naturalLandscapeMr: 'ताम्हिणी घाटातील घनदाट जंगल, धबधबे आणि मुळशी जलाशयाचे विस्तीर्ण पात्र.',
    rivers: ['Mula River', 'Mutha Headwaters'],
    mountainRanges: ['Sahyadri Crest', 'Tamhini Ghat', 'Korigad–Dhangad Ridge'],
    lakesAndDams: ['Mulshi Dam', 'Temghar Dam', 'Varasgaon Backwaters'],
    forestAreas: ['Tamhini Wildlife Sanctuary', 'Mulshi Sacred Groves (Devrais)'],
    signatureSlug: 'tamhini-ghat',
    video: {
      available: false,
      titleEn: 'Stories of Mulshi — Tamhini Ghats, Devrais & Reservoirs',
      titleMr: 'मुळशीच्या कथा — ताम्हिणी घाट, देवराया आणि जलाशय',
      descriptionEn: 'Visual showcase of Tamhini Wildlife Sanctuary, Korigad hill fort, and Mulshi reservoir landscapes.',
      descriptionMr: 'ताम्हिणी अभयारण्य, कोरीगड किल्ला आणि मुळशी खोऱ्यातील निसर्गवैभवाचा माहितीपट.',
    },
  },
  velhe: {
    importantTownsEn: ['Velhe', 'Pasali', 'Panshet', 'Gunjawane'],
    importantTownsMr: ['वेल्हे', 'पासली', 'पानशेत', 'गुंजवणे'],
    culturalIdentityEn: 'Cradle of Swarajya—housing Torna (first fort captured by Shivaji Maharaj) and Rajgad (capital of the Maratha Empire for over 25 years).',
    culturalIdentityMr: 'स्वराज्याची पहिली राजधानी राजगड आणि शिवरायांनी जिंकलेला पहिला किल्ला तोरणा यांची पावन भूमी.',
    naturalLandscapeEn: 'Rugged high-altitude Sahyadri ridges (1,376–1,403 m MSL), dramatic balekillas, and deep Panshet-Varasgaon valleys.',
    naturalLandscapeMr: '१,३७६ ते १,४०३ मीटर उंचीच्या सह्याद्रीच्या रांगा, उत्तुंग बालेकिल्ले आणि पानशेत-वरसगाव खोरे.',
    rivers: ['Kanand River', 'Mose River', 'Gunjavani River'],
    mountainRanges: ['Rajgad–Torna Sahyadri Massif', 'Madhe Ghat'],
    lakesAndDams: ['Panshet Dam', 'Varasgaon Dam', 'Gunjavani Dam'],
    forestAreas: ['Velhe Reserve Forest', 'Madhe Ghat Forest'],
    signatureSlug: 'rajgad-fort',
    video: {
      available: false,
      titleEn: 'Stories of Velhe — Rajgad, Torna & the Dawn of Swarajya',
      titleMr: 'वेल्हेच्या कथा — राजगड, तोरणा आणि स्वराज्याची पहाट',
      descriptionEn: 'Documentary look at Rajgad’s Padmavati, Suvela, and Sanjeevani machis and Torna’s towering ridge.',
      descriptionMr: 'राजगडावरील माच्या आणि तोरणा किल्ल्याच्या ऐतिहासिक महत्त्वाची सफर.',
    },
  },
  bhor: {
    importantTownsEn: ['Bhor', 'Nasrapur', 'Bhatghar', 'Varandha'],
    importantTownsMr: ['भोर', 'नसरापूर', 'भाटघर', 'वरंधा'],
    culturalIdentityEn: 'Former princely state of the Pant Sachiv rulers, celebrated for Bhor Rajwada, Baneshwar temple, and scenic ghat corridors.',
    culturalIdentityMr: 'पंत सचिवांचे ऐतिहासिक भोर संस्थान, भोर राजवाडा आणि बनेश्वर मंदिराची सांस्कृतिक ओळख.',
    naturalLandscapeEn: 'Nira river valley flanked by Varandha Ghat cliffs and the monumental Bhatghar Dam.',
    naturalLandscapeMr: 'नीरा नदीचे खोरे, वरंधा घाटाचे कडे आणि ऐतिहासिक भाटघर धरण.',
    rivers: ['Nira River', 'Velvandi River'],
    mountainRanges: ['Varandha Ghat', 'Rohida–Kenjalgad Ridge'],
    lakesAndDams: ['Bhatghar Dam', 'Nira Deoghar Dam'],
    forestAreas: ['Baneshwar Forest Grove', 'Varandha Ghat Forest'],
    signatureSlug: 'bhor-rajwada-palace',
    video: {
      available: false,
      titleEn: 'Stories of Bhor — Rajwada Heritage, Rohida & Bhatghar',
      titleMr: 'भोरच्या कथा — राजवाडा वारसा, रोहिडा आणि भाटघर',
      descriptionEn: 'Exploring Bhor’s princely architecture, Rohida hill fort, and the engineering heritage of Bhatghar Dam.',
      descriptionMr: 'भोर राजवाडा, रोहिडा किल्ला आणि भाटघर धरणाच्या वारशाची सफर.',
    },
  },
  purandar: {
    importantTownsEn: ['Saswad', 'Jejuri', 'Narayanpur', 'Khed Shivapur'],
    importantTownsMr: ['सासवड', 'जेजुरी', 'नारायणपूर', 'खेड शिवापूर'],
    culturalIdentityEn: 'Birthplace of Chhatrapati Sambhaji Maharaj at Purandar Fort and home to Maharashtra’s revered Khandoba temple at Jejuri.',
    culturalIdentityMr: 'छत्रपती संभाजी महाराजांचे जन्मस्थान पुरंदर किल्ला आणि महाराष्ट्राचे कुलदैवत जेजुरीचा खंडोबा.',
    naturalLandscapeEn: 'Semi-arid rolling hills transitioning from the Sinhagad-Bhuleshwar range to the Karha river plateau.',
    naturalLandscapeMr: 'भुलेश्वर डोंगररांग ते कऱ्हा नदीच्या पठारापर्यंत पसरलेला डोंगराळ प्रदेश.',
    rivers: ['Karha River', 'Shivganga Stream'],
    mountainRanges: ['Purandar–Vajragad Massif', 'Dive Ghat'],
    lakesAndDams: ['Veer Dam (Boundary)', 'Malharsagar'],
    forestAreas: ['Purandar Hills Reserve Forest'],
    signatureSlug: 'purandar-fort',
    video: {
      available: false,
      titleEn: 'Stories of Purandar — Fortress of Sambhaji Maharaj & Jejuri',
      titleMr: 'पुरंदरच्या कथा — संभाजी महाराजांचा पुरंदर आणि जेजुरी',
      descriptionEn: 'Historical showcase of Purandar-Vajragad twin forts, Murarbaji Deshpande’s valor, and Jejuri’s golden bhandara traditions.',
      descriptionMr: 'पुरंदर-वज्रगड, मुरारबाजी देशपांडे यांचे शौर्य आणि जेजुरी गडाची सांस्कृतिक परंपरा.',
    },
  },
  baramati: {
    importantTownsEn: ['Baramati', 'Morgaon', 'Supe', 'Malegaon'],
    importantTownsMr: ['बारामती', 'मोरगाव', 'सुपा', 'माळेगाव'],
    culturalIdentityEn: 'Starting shrine of the sacred Ashtavinayak pilgrimage (Morgaon Mayureshwar) and agricultural/educational hub of eastern Pune.',
    culturalIdentityMr: 'अष्टविनायक यात्रेचे आद्यपीठ मोरगावचे मयूरेश्वर मंदिर आणि पूर्व पुण्यातील शैक्षणिक व कृषी केंद्र.',
    naturalLandscapeEn: 'Expansive Deccan plains watered by the Karha and Nira river basins with grassland habitats.',
    naturalLandscapeMr: 'कऱ्हा आणि नीरा नद्यांच्या खोऱ्यातील सुपीक पठारी प्रदेश आणि गवताळ माळरान.',
    rivers: ['Karha River', 'Nira River'],
    mountainRanges: ['Eastern Deccan Plateau'],
    lakesAndDams: ['Nira Left Bank Canal Reservoirs'],
    forestAreas: ['Mayureshwar Wildlife Sanctuary (Supe)'],
    signatureSlug: 'morgaon-mayureshwar-ganpati',
    video: {
      available: false,
      titleEn: 'Stories of Baramati — Morgaon Ashtavinayak & Supe Grasslands',
      titleMr: 'बारामतीच्या कथा — मोरगाव अष्टविनायक आणि सुपे अभयारण्य',
      descriptionEn: 'Pilgrimage heritage of Mayureshwar Ganpati and chinkara grassland conservation at Supe.',
      descriptionMr: 'मोरगावच्या मयूरेश्वर गणपतीचा वारसा आणि सुपे येथील चिंकारा अभयारण्याची ओळख.',
    },
  },
  indapur: {
    importantTownsEn: ['Indapur', 'Bhigwan', 'Nimgaon Ketki', 'Bawda'],
    importantTownsMr: ['इंदापूर', 'भिगवण', 'निमगाव केतकी', 'बावडा'],
    culturalIdentityEn: 'Easternmost riverine culture along the Bhima and Nira confluence, famed for migratory flamingos at Bhigwan.',
    culturalIdentityMr: 'भीमा-नीरा संगमावरील संस्कृती आणि फ्लेमिंगो पक्ष्यांसाठी प्रसिद्ध भिगवण पाणथळ क्षेत्र.',
    naturalLandscapeEn: 'Broad Ujani (Bhima) backwater wetlands attracting thousands of migratory waterbirds each winter.',
    naturalLandscapeMr: 'उजनी धरणाचे विस्तीर्ण पाणलोट क्षेत्र आणि स्थलांतरित पक्ष्यांचे नंदनवन.',
    rivers: ['Bhima River', 'Nira River'],
    mountainRanges: ['Eastern Bhima Basin Plains'],
    lakesAndDams: ['Ujani Dam Backwaters (Bhigwan)'],
    forestAreas: ['Bhigwan Wetland Bird Sanctuary'],
    video: {
      available: false,
      titleEn: 'Stories of Indapur — Bhigwan Wetlands & Bhima-Nira Confluence',
      titleMr: 'इंदापूरच्या कथा — भिगवण पक्षी अभयारण्य आणि भीमा-नीरा संगम',
      descriptionEn: 'Ecological showcase of Ujani backwaters, greater flamingos, and historic Indapur heritage.',
      descriptionMr: 'भिगवणमधील स्थलांतरित पक्षी आणि उजनी पाणथळ परिसराचा माहितीपट.',
    },
  },
  daund: {
    importantTownsEn: ['Daund', 'Patas', 'Yavat', 'Kedgaon', 'Bhuleshwar'],
    importantTownsMr: ['दौंड', 'पाटस', 'यवत', 'केडगाव', 'भुलेश्वर'],
    culturalIdentityEn: 'Historic railway junction and home to the intricately carved 13th-century Yadava-era Bhuleshwar Shiva Temple.',
    culturalIdentityMr: 'ऐतिहासिक रेल्वे जंक्शन आणि १३ व्या शतकातील यादवकालीन कोरीव काम असलेले भुलेश्वर शिवमंदिर.',
    naturalLandscapeEn: 'Bhima river plains bordered on the south-west by the isolated Bhuleshwar hill spur.',
    naturalLandscapeMr: 'भीमा नदीचे मैदान आणि नैऋत्येस असलेली भुलेश्वर डोंगररांग.',
    rivers: ['Bhima River', 'Mula-Mutha River'],
    mountainRanges: ['Bhuleshwar Hill Spur'],
    lakesAndDams: ['Victoria Reservoir'],
    forestAreas: ['Bhuleshwar Scrub Forest'],
    video: {
      available: false,
      titleEn: 'Stories of Daund — Yadava Carvings of Bhuleshwar & Bhima Plains',
      titleMr: 'दौंडच्या कथा — भुलेश्वर मंदिर शिल्पकला आणि भीमा खोरे',
      descriptionEn: 'Architectural heritage of Bhuleshwar Temple and the historical rail and river corridors of Daund.',
      descriptionMr: 'भुलेश्वर मंदिरातील अद्वितीय शिल्पकला आणि दौंडच्या ऐतिहासिक वारशाची सफर.',
    },
  },
  shirur: {
    importantTownsEn: ['Shirur', 'Ranjangaon', 'Shikrapur', 'Nighoj', 'Vadhu Budruk'],
    importantTownsMr: ['शिरूर', 'रांजणगाव', 'शिक्रापूर', 'निघोज', 'वढू बुद्रुक'],
    culturalIdentityEn: 'Sacred Ashtavinayak shrine of Ranjangaon Mahaganpati and the deeply revered Samadhi of Chhatrapati Sambhaji Maharaj at Vadhu Budruk.',
    culturalIdentityMr: 'अष्टविनायक महागणपती (रांजणगाव) आणि छत्रपती संभाजी महाराजांचे समाधीस्थळ (वढू बुद्रुक).',
    naturalLandscapeEn: 'Ghod and Bhima river basins featuring natural basalt potholes at Nighoj along the Kukadi river.',
    naturalLandscapeMr: 'घोड आणि भीमा नद्यांचे खोरे तसेच कुकडी नदीपात्रातील निघोजचे नैसर्गिक रांजणखळगे.',
    rivers: ['Ghod River', 'Bhima River', 'Kukadi River'],
    mountainRanges: ['Eastern Deccan Uplands'],
    lakesAndDams: ['Chaskaman Canal Basin', 'Ghod Reservoir'],
    forestAreas: ['Ranjangaon–Shirur Grassland Belt'],
    video: {
      available: false,
      titleEn: 'Stories of Shirur — Ranjangaon Mahaganpati & Vadhu Budruk',
      titleMr: 'शिरूरच्या कथा — रांजणगाव महागणपती आणि वढू बुद्रुक',
      descriptionEn: 'Pilgrimage and Maratha history across Ranjangaon, Vadhu Budruk, and Nighoj potholes.',
      descriptionMr: 'रांजणगाव महागणपती, वढू बुद्रुक समाधीस्थळ आणि निघोज रांजणखळग्यांचा परिचय.',
    },
  },
  khed: {
    importantTownsEn: ['Rajgurunagar', 'Alandi', 'Chakan', 'Dehu (Border)'],
    importantTownsMr: ['राजगुरुनगर', 'आळंदी', 'चाकण', 'देहू (सीमा)'],
    culturalIdentityEn: 'Birthplace of freedom fighter Shaheed Shivaram Hari Rajguru, Saint Dnyaneshwar’s Samadhi at Alandi, and Chakan’s Sangram Durg fort.',
    culturalIdentityMr: 'क्रांतिकारक हुतात्मा राजगुरू यांचे जन्मस्थान, संत ज्ञानेश्वर महाराजांची आळंदी आणि चाकणचा संग्रामदुर्ग.',
    naturalLandscapeEn: 'Bhima and Indrayani river valleys backed by the western Bhamchandra and Sahyadri hills.',
    naturalLandscapeMr: 'भीमा आणि इंद्रायणी नद्यांचे खोरे तसेच भामचंद्र डोंगररांग.',
    rivers: ['Bhima River', 'Indrayani River', 'Bhama River'],
    mountainRanges: ['Bhamchandra Hill', 'Sahyadri Eastern Spurs'],
    lakesAndDams: ['Chaskaman Dam', 'Bhama Askhed Dam'],
    forestAreas: ['Bhamchandra Forest Reserve'],
    signatureSlug: 'alandi-dnyaneshwar-mandir',
    video: {
      available: false,
      titleEn: 'Stories of Khed — Alandi Warkari Heritage, Rajguru & Chakan Fort',
      titleMr: 'खेडच्या कथा — आळंदी वारकरी संप्रदाय, राजगुरू आणि चाकण किल्ला',
      descriptionEn: 'Discover Alandi’s centuries-old Warkari tradition, Chakan’s Sangram Durg, and Rajgurunagar.',
      descriptionMr: 'आळंदीची वारी परंपरा, हुतात्मा राजगुरू स्मृतिस्थळ आणि चाकण किल्ल्याचा इतिहास.',
    },
  },
  ambegaon: {
    importantTownsEn: ['Ghodegaon', 'Manchar', 'Bhimashankar', 'Dimbhe'],
    importantTownsMr: ['घोडेगाव', 'मंचर', 'भीमाशंकर', 'डिंभे'],
    culturalIdentityEn: 'Home to Shri Bhimashankar Jyotirlinga (one of India’s 12 sacred Jyotirlingas) and Sahyadri tribal heritage.',
    culturalIdentityMr: 'बारा ज्योतिर्लिंगांपैकी एक श्री क्षेत्र भीमाशंकर आणि सह्याद्रीतील आदिवासी संस्कृती.',
    naturalLandscapeEn: 'Dense evergreen cloud forests of Bhimashankar Sanctuary, origin of the Bhima River, and Dimbhe Dam.',
    naturalLandscapeMr: 'भीमाशंकर अभयारण्यातील सदाहरित जंगल, भीमा नदीचे उगमस्थान आणि डिंभे धरण.',
    rivers: ['Bhima River (Origin)', 'Ghod River'],
    mountainRanges: ['Bhimashankar Sahyadri Crest', 'Ahupe Ghat'],
    lakesAndDams: ['Dimbhe Dam'],
    forestAreas: ['Bhimashankar Wildlife Sanctuary (Shekru Habitat)'],
    signatureSlug: 'bhimashankar-temple',
    video: {
      available: false,
      titleEn: 'Stories of Ambegaon — Bhimashankar Jyotirlinga & Rainforest',
      titleMr: 'आंबेगावच्या कथा — भीमाशंकर ज्योतिर्लिंग आणि अभयारण्य',
      descriptionEn: 'Journey through the sacred Bhimashankar Jyotirlinga, origin of the Bhima river, and Shekru sanctuary.',
      descriptionMr: 'भीमाशंकर ज्योतिर्लिंग, भीमा नदीचा उगम आणि शेकरू अभयारण्याची माहिती.',
    },
  },
  junnar: {
    importantTownsEn: ['Junnar', 'Ozar', 'Lenyadri', 'Narayangaon', 'Naneghat'],
    importantTownsMr: ['जुन्नर', 'ओझर', 'लेण्याद्री', 'नारायणगाव', 'नाणेघाट'],
    culturalIdentityEn: 'Birthplace of Chhatrapati Shivaji Maharaj at Shivneri Fort, twin Ashtavinayak shrines (Lenyadri & Ozar), and Satavahana-era Naneghat trade pass.',
    culturalIdentityMr: 'छत्रपती शिवाजी महाराजांचे जन्मस्थान शिवनेरी किल्ला, लेण्याद्री व ओझर अष्टविनायक आणि सातवाहनकालीन नाणेघाट.',
    naturalLandscapeEn: 'Dramatic Sahyadri fortresses (Shivneri, Hadsar, Chavand, Jivdhan), ancient rock-cut caves, and Kukadi river dams.',
    naturalLandscapeMr: 'शिवनेरी, हडसर, चावंड, जीवधन किल्ले, कोरीव लेणी आणि कुकडी नदी खोरे.',
    rivers: ['Kukadi River', 'Pushpavati River', 'Meena River'],
    mountainRanges: ['Naneghat–Jivdhan Range', 'Malshej Ghat', 'Harishchandragad Southern Spur'],
    lakesAndDams: ['Manikdoh Dam', 'Yedgaon Dam', 'Wadaj Dam', 'Pimpalgaon Joga Dam'],
    forestAreas: ['Junnar Sahyadri Forest Reserve', 'Naneghat Forest'],
    signatureSlug: 'shivneri-fort',
    video: {
      available: false,
      titleEn: 'Stories of Junnar — Shivneri Birthplace, Lenyadri & Naneghat',
      titleMr: 'जुन्नरच्या कथा — शिवनेरी जन्मभूमी, लेण्याद्री आणि नाणेघाट',
      descriptionEn: 'Exploring Shivneri Fort, Satavahana inscriptions at Naneghat, and Lenyadri-Ozar Ashtavinayak heritage.',
      descriptionMr: 'शिवनेरी किल्ला, नाणेघाटातील शिलालेख आणि लेण्याद्री-ओझरच्या ऐतिहासिक वारशाची सफर.',
    },
  },
};

export interface EnrichedTalukaDetails {
  taluka: TalukaDefinition;
  geo: TalukaGeographicalProfile;
  destinations: ExperiencePlace[];
  mostVisited: ExperiencePlace[];
  centreOfAttraction: ExperiencePlace | null;
}

export function getTalukaEnrichedDetails(
  talukaId: string,
  allPlaces: ExperiencePlace[]
): EnrichedTalukaDetails | null {
  const taluka = PUNE_TALUKAS.find((t) => t.id === talukaId);
  if (!taluka) return null;

  const geo = TALUKA_GEO_PROFILES[taluka.id] || TALUKA_GEO_PROFILES['pune-city'];

  const destinations = allPlaces.filter((p) => {
    const resolved = getTalukaOrRegion(p.latitude, p.longitude, p.address);
    return resolved.id === taluka.id;
  });

  // Sort editorial popularity list cleanly: signature attraction first, then places with verified photos & rich descriptions
  const mostVisited = [...destinations].sort((a, b) => {
    if (a.slug === geo.signatureSlug) return -1;
    if (b.slug === geo.signatureSlug) return 1;
    const scoreA = (a.image_url ? 2 : 0) + (a.description ? 1 : 0);
    const scoreB = (b.image_url ? 2 : 0) + (b.description ? 1 : 0);
    return scoreB - scoreA;
  });

  const centreOfAttraction =
    (geo.signatureSlug && allPlaces.find((p) => p.slug === geo.signatureSlug)) ||
    mostVisited[0] ||
    null;

  return {
    taluka,
    geo,
    destinations,
    mostVisited,
    centreOfAttraction,
  };
}
