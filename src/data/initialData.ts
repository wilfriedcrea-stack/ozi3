import { 
  Series, 
  Teaser, 
  PressRelease, 
  MediaKitAsset, 
  AppVersionInfo, 
  AnalyticsOverview,
  AdminUser,
  MonetizationSettings,
  CreatorPayout,
  ReportedComment,
  ModerationLog,
  HomeHeroSlide
} from '../types';

export const INITIAL_SERIES: Series[] = [
  {
    "id": "arcane-zaun-abidjan",
    "title": "Arcane : Les Flammes de la Lagune",
    "slug": "arcane-lagune",
    "author": "Riot Games & OZI Studio",
    "artist": "Fortiche Production",
    "country": "Côte d'Ivoire / France",
    "synopsis": "Entre la haute-ville scintillante de Piltover et les souterrains brumeux de Zaun, deux soeurs séparées par le destin se livrent une guerre fratricide impitoyable.",
    "genre": "Sci-Fi & Cyberpunk",
    "format": "série",
    "secondaryGenres": [
      "Action & Shonen",
      "Romance & Drame"
    ],
    "tags": [
      "Hextech",
      "Soeurs",
      "Bataille",
      "Chefs d'oeuvre",
      "Punk"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1515260268569-9271009adfdb?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 18,
    "isFeatured": true,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "16+",
    "updatedAt": "2026-08-29",
    "chapters": []
  },
  {
    "id": "dakar-drift",
    "title": "Dakar Street Racers",
    "slug": "dakar-street-racers",
    "author": "Malick Seck",
    "artist": "Ibrahim Fall",
    "country": "Sénégal",
    "synopsis": "Sur la corniche de Dakar et dans les ruelles animées de la Médina, des pilotes clandestins s'affrontent dans des courses effrénées au volant de bolides hybrides customisés. Amour, adrénaline et rivalités de quartiers.",
    "genre": "Action & Shonen",
    "format": "série",
    "secondaryGenres": [
      "Jeunesse & Aventure"
    ],
    "tags": [
      "Courses Urbaines",
      "Vitesse",
      "Fraternité",
      "Dakar Nocturne"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 14,
    "isFeatured": false,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "12+",
    "updatedAt": "2026-08-18",
    "chapters": []
  },
  {
    "id": "gladiator-kolwezi",
    "title": "Gladiateur : Le Sang de l'Arène",
    "slug": "gladiateur-arene",
    "author": "Ridley S. & Marc Zadi",
    "artist": "David Kouassi",
    "country": "RD Congo / Côte d'Ivoire",
    "synopsis": "Général déchu trahi par l'Empereur félon, Maximus devient le plus redoutable des gladiateurs pour assouvir sa vengeance devant le Colisée.",
    "genre": "Action & Shonen",
    "format": "film",
    "secondaryGenres": [
      "Arts Martiaux",
      "Mythologie & Histoire"
    ],
    "tags": [
      "Rome",
      "Arène",
      "Vengeance",
      "Honneur",
      "Guerre"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1600&q=80",
    "status": "completed",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": false,
    "isExclusive": false,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "16+",
    "updatedAt": "2026-08-21",
    "chapters": []
  },
  {
    "id": "kaguya-love-war",
    "title": "Kaguya-sama : Love is War (Édition OZI)",
    "slug": "kaguya-sama-love-is-war",
    "author": "Aka Akasaka & OZI Translation",
    "artist": "Shueisha & A-1 Pictures",
    "country": "International / Japon",
    "synopsis": "Au sein de l'Académie d'élite, deux génies trop fiers s'aiment en secret et mettent au point des stratagèmes psychologiques hilarants pour forcer l'autre à se confesser en premier.",
    "genre": "Comédie",
    "format": "série",
    "secondaryGenres": [
      "Romance & Drame",
      "Jeunesse & Aventure"
    ],
    "tags": [
      "Comédie Romantique",
      "Génie",
      "Bataille Intellectuelle",
      "Humour"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 30,
    "isFeatured": true,
    "isExclusive": false,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-27",
    "chapters": []
  },
  {
    "id": "kemet-legend",
    "title": "La Légende de Kemet",
    "slug": "la-legende-de-kemet",
    "author": "Kofi Mensah",
    "artist": "Awa Diallo",
    "country": "Sénégal / Côte d'Ivoire",
    "synopsis": "Dans une Afrique mythologique où les divinités du Nil et les esprits ancestraux s'affrontent, un jeune forgeron orphelin découvre qu'il est l'héritier du sceptre d'Orishas. Entre guerres de clans et pouvoirs cosmiques, sa destinée va bouleverser l'univers.",
    "genre": "Mythologie & Histoire",
    "format": "série",
    "secondaryGenres": [
      "Action & Shonen",
      "Mythologie & Histoire"
    ],
    "tags": [
      "Magie Noire",
      "Dieux Anciens",
      "Combats Épiques",
      "Destinée",
      "Héros"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 28,
    "isFeatured": true,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-25",
    "chapters": [
      {
        "id": "kemet-ch-1",
        "seriesId": "kemet-legend",
        "chapterNumber": 1,
        "title": "L'Éveil du Sceptre d'Or",
        "releaseDate": "2025-01-10",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 6,
        "summary": "Kofi découvre une roche incandescente au fond de la forge interdite de son grand-père.",
        "pages": [
          "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80"
        ]
      },
      {
        "id": "kemet-ch-2",
        "seriesId": "kemet-legend",
        "chapterNumber": 2,
        "title": "L'Attaque des Gardiens d'Ombre",
        "releaseDate": "2025-01-17",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 7,
        "summary": "Les émissaires du royaume des Ténèbres assiègent la cité sacrée.",
        "pages": [
          "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=800&q=80"
        ]
      },
      {
        "id": "kemet-ch-3",
        "seriesId": "kemet-legend",
        "chapterNumber": 3,
        "title": "Le Pacte des Sept Flammes",
        "releaseDate": "2025-01-24",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 8,
        "summary": "Pour sauver les siens, Kofi doit accepter le rituel de passage ancestral.",
        "pages": [
          "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80"
        ]
      }
    ]
  },
  {
    "id": "la-vie-est-belle",
    "title": "La Vie est Belle : Mémoires d'Abidjan",
    "slug": "la-vie-est-belle",
    "author": "Aïcha Coulibaly",
    "artist": "Kader Ouattara",
    "country": "Côte d'Ivoire",
    "synopsis": "Une chronique touchante et lumineuse sur la joie, la musique et l'amour au coeur de Treichville dans les années d'or.",
    "genre": "Romance & Drame",
    "format": "film",
    "secondaryGenres": [
      "Tranche de vie",
      "Comédie"
    ],
    "tags": [
      "Émotion",
      "Musique",
      "Famille",
      "Vintage",
      "Amour"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1600&q=80",
    "status": "completed",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": false,
    "isExclusive": true,
    "isTrending": false,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-19",
    "chapters": []
  },
  {
    "id": "le-robot-sauvage",
    "title": "Le Robot Sauvage de la Lagune",
    "slug": "le-robot-sauvage",
    "author": "OZI Studio & Peter Brown",
    "artist": "Chris Sanders Style",
    "country": "Sénégal / International",
    "synopsis": "Échouée sur une île tropicale inhabitée au large du Golfe de Guinée, l'unité robotique Rozzum 7134 apprend à survivre et à communiquer avec la faune sauvage.",
    "genre": "Sci-Fi & Cyberpunk",
    "format": "film",
    "secondaryGenres": [
      "Jeunesse & Aventure"
    ],
    "tags": [
      "Robot",
      "Nature",
      "Émotion",
      "Animation",
      "Famille"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1600&q=80",
    "status": "completed",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": true,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-28",
    "chapters": []
  },
  {
    "id": "neo-abidjan-2088",
    "title": "Neo-Abidjan 2088",
    "slug": "neo-abidjan-2088",
    "author": "Yannick Bamba",
    "artist": "Tidiane Traoré",
    "country": "Côte d'Ivoire",
    "synopsis": "Dans une mégapole ivoirienne cyberpunk dominée par les intelligences artificielles et les conglomérats de nanotechnologie lagunaires, une pirate informatique traque les secrets d'un mystérieux réseau de transfert de conscience humaine.",
    "genre": "Sci-Fi & Cyberpunk",
    "format": "série",
    "secondaryGenres": [
      "Thriller & Mystère",
      "Action & Shonen"
    ],
    "tags": [
      "Cyberpunk",
      "Hacking",
      "Futurisme",
      "Dystopie",
      "Lagune Électrique"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1515260268569-9271009adfdb?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 22,
    "isFeatured": true,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "16+",
    "updatedAt": "2026-08-22",
    "chapters": [
      {
        "id": "neo-ch-1",
        "seriesId": "neo-abidjan-2088",
        "chapterNumber": 1,
        "title": "Fréquence Fantôme",
        "releaseDate": "2025-02-01",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 5,
        "summary": "Une intrusion réseau au coeur du Plateau déclenche l'alerte rouge maximale.",
        "pages": [
          "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=800&q=80"
        ]
      }
    ]
  },
  {
    "id": "ombre-baobab",
    "title": "L'Ombre du Baobab Sacré",
    "slug": "l-ombre-du-baobab-sacre",
    "author": "Aminata Ndiaye",
    "artist": "Chérif Keïta",
    "country": "Mali / Sénégal",
    "synopsis": "Chaque siècle, le Grand Baobab millénaire choisit une gardienne pour sceller le gouffre des Songes. Lorsque de mystérieuses disparitions frappent les villages alentour, Amina doit réveiller des incantations oubliées depuis des générations.",
    "genre": "Mythologie & Histoire",
    "format": "série",
    "secondaryGenres": [
      "Thriller & Mystère"
    ],
    "tags": [
      "Esprits",
      "Contes & Légendes",
      "Enquête",
      "Tradition & Mystère"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 16,
    "isFeatured": true,
    "isExclusive": false,
    "isTrending": false,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-20",
    "chapters": [
      {
        "id": "ombre-ch-1",
        "seriesId": "ombre-baobab",
        "chapterNumber": 1,
        "title": "Le Murmure des Feuilles",
        "releaseDate": "2025-03-05",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 6,
        "summary": "Le baobab tremble pour la première fois en cent ans.",
        "pages": [
          "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80",
          "https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=800&q=80"
        ]
      }
    ]
  },
  {
    "id": "reine-ebene",
    "title": "Reine d'Ébène : Les Noces de Sable",
    "slug": "reine-d-ebene",
    "author": "Fatouma Touré",
    "artist": "Nathalie Kouamé",
    "country": "Cameroun / Bénin",
    "synopsis": "Dans les cours royales du 17ème siècle, la princesse Sika refuse un mariage arrangé avec l'Empire rival et fomente une révolution secrète guidée par les guerrières Amazones.",
    "genre": "Romance & Drame",
    "format": "film",
    "secondaryGenres": [
      "Mythologie & Histoire"
    ],
    "tags": [
      "Amazones",
      "Intrigues Royales",
      "Amour Interdit",
      "Courage"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 19,
    "isFeatured": false,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "12+",
    "updatedAt": "2026-08-24",
    "chapters": []
  },
  {
    "id": "seigneur-anneaux-sahara",
    "title": "Les Seigneurs des Sables : Le Retour du Roi",
    "slug": "les-seigneurs-des-sables",
    "author": "J.K. Diawara",
    "artist": "Moussa Cissé",
    "country": "Mali / Mauritanie",
    "synopsis": "L'ultime bataille pour le trône de Tombouctou commence. Les armées de lumière et les spectres des dunes se rassemblent devant la Forteresse Noire.",
    "genre": "Mythologie & Histoire",
    "format": "film",
    "secondaryGenres": [
      "Action & Shonen",
      "Mythologie & Histoire"
    ],
    "tags": [
      "Épique",
      "Bataille",
      "Couronne",
      "Magie",
      "Honneur"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1600&q=80",
    "status": "completed",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": true,
    "isExclusive": false,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-26",
    "chapters": []
  },
  {
    "id": "series-1787959963374",
    "title": "DIOM",
    "slug": "diom",
    "author": "Wilfried K Soleil",
    "artist": "Wilfried K Soleil",
    "country": "Côte d'Ivoire",
    "synopsis": "une nouvelle découverte",
    "genre": "Action & Shonen",
    "format": "série",
    "secondaryGenres": [],
    "tags": [
      "Afro-Futurisme",
      "Webtoon",
      "Épique"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": false,
    "isExclusive": true,
    "isTrending": false,
    "releaseYear": 2026,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-28",
    "chapters": [
      {
        "id": "ch-1-1787959963373",
        "seriesId": "series-1787959963374",
        "chapterNumber": 1,
        "title": "Prologue : L'Appel des Racines",
        "releaseDate": "2026-08-28",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 4,
        "summary": "Le commencement de la légende.",
        "pages": [
          "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=80",
          "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=80"
        ]
      }
    ]
  },
  {
    "id": "series-1790073139111",
    "title": "Dumbellion",
    "slug": "dumbellion",
    "author": "Wil Soleil K",
    "artist": "Wil Soleil K",
    "country": "Côte d'Ivoire",
    "synopsis": "Dumbellion c'est l'histoire d'une tour",
    "genre": "Thriller & Mystère",
    "format": "série",
    "secondaryGenres": [],
    "tags": [
      "Afro-Futurisme",
      "Webtoon",
      "Épique"
    ],
    "coverUrl": "http://ozibd.net/webtoon/cover1.png",
    "bannerUrl": "http://ozibd.net/webtoon/ban.png",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": false,
    "isExclusive": true,
    "isTrending": false,
    "releaseYear": 2026,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-09-22",
    "chapters": [
      {
        "id": "ch-1790074706051",
        "seriesId": "series-1790073139111",
        "chapterNumber": 1,
        "title": "golden start",
        "releaseDate": "2026-09-22",
        "isFree": true,
        "coinsRequired": 0,
        "likesCount": 0,
        "readTimeMinutes": 6,
        "summary": "",
        "pages": [
          "/images/seed/dumbellion/ch1-01.webp",
          "/images/seed/dumbellion/ch1-02.webp",
          "/images/seed/dumbellion/ch1-03.webp",
          "/images/seed/dumbellion/ch1-04.webp",
          "/images/seed/dumbellion/ch1-05.webp",
          "/images/seed/dumbellion/ch1-06.webp",
          "/images/seed/dumbellion/ch1-07.webp",
          "/images/seed/dumbellion/ch1-08.webp",
          "/images/seed/dumbellion/ch1-09.webp",
          "/images/seed/dumbellion/ch1-10.webp",
          "/images/seed/dumbellion/ch1-11.webp",
          "/images/seed/dumbellion/ch1-12.webp",
          "/images/seed/dumbellion/ch1-13.webp",
          "/images/seed/dumbellion/ch1-14.webp",
          "/images/seed/dumbellion/ch1-15.webp",
          "/images/seed/dumbellion/ch1-16.webp",
          "/images/seed/dumbellion/ch1-17.webp",
          "/images/seed/dumbellion/ch1-18.webp",
          "/images/seed/dumbellion/ch1-19.webp",
          "/images/seed/dumbellion/ch1-20.webp"
        ]
      }
    ]
  },
  {
    "id": "simbba-twilight",
    "title": "Simbba : Le Guerrier du Crépuscule",
    "slug": "simbba-le-guerrier",
    "author": "Jean-Luc Owona",
    "artist": "Gaston M'Peko",
    "country": "RD Congo / Gabon",
    "synopsis": "Élevé au coeur de la grande forêt équatoriale par une guilde secrète d'artistes martiaux, Simbba maîtrise la technique ancestrale du Fauve d'Or. Mais un tournoi clandestin va l'obliger à révéler sa véritable identité.",
    "genre": "Arts Martiaux",
    "format": "série",
    "secondaryGenres": [
      "Action & Shonen"
    ],
    "tags": [
      "Combat au Corps à Corps",
      "Tournoi",
      "Honneur",
      "Puissance"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1515260268569-9271009adfdb?auto=format&fit=crop&w=1600&q=80",
    "status": "ongoing",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 20,
    "isFeatured": false,
    "isExclusive": false,
    "isTrending": false,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-15",
    "chapters": []
  },
  {
    "id": "voyage-chihiro-ancestral",
    "title": "Le Voyage d'Amina au Pays des Esprits",
    "slug": "le-voyage-d-amina",
    "author": "Hayo Miyazaki & OZI Team",
    "artist": "Studio Ghibli Africa",
    "country": "Bénin / Togo",
    "synopsis": "Perdue dans un marché enchanté où les dieux se reposent, la jeune Amina doit trouver le courage de libérer ses parents transformés par un mauvais sortilège.",
    "genre": "Mythologie & Histoire",
    "format": "film",
    "secondaryGenres": [
      "Jeunesse & Aventure"
    ],
    "tags": [
      "Esprits",
      "Enchantement",
      "Famille",
      "Tradition",
      "Poésie"
    ],
    "coverUrl": "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80",
    "bannerUrl": "https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=1600&q=80",
    "status": "completed",
    "rating": 0,
    "reviewsCount": 0,
    "totalReads": 0,
    "totalLikes": 0,
    "chaptersCount": 1,
    "isFeatured": true,
    "isExclusive": true,
    "isTrending": true,
    "releaseYear": 2025,
    "language": "Français",
    "ageRating": "Tous publics",
    "updatedAt": "2026-08-27",
    "chapters": []
  }
];

export const INITIAL_TEASERS: Teaser[] = [
  {
    id: 'teaser-1',
    title: 'La Légende de Kemet — Trailer Officiel de Lancement',
    seriesId: 'kemet-legend',
    seriesTitle: 'La Légende de Kemet',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    thumbnailUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1200&q=80',
    duration: '01:45',
    viewsCount: 0,
    description: 'Plongez dans l\'univers épique de Kofi et des divinités oubliées. Une animation vibrante et des planches haute définition à découvrir en exclusivité sur OZI.',
    type: 'trailer',
    releaseDate: '2026-07-15',
    featured: true
  },
  {
    id: 'teaser-2',
    title: 'Neo-Abidjan 2088 — Motion Comic Teaser #1',
    seriesId: 'neo-abidjan-2088',
    seriesTitle: 'Neo-Abidjan 2088',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    thumbnailUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=80',
    duration: '02:10',
    viewsCount: 0,
    description: 'Bande-son électro-afrobeat et néons éblouissants : découvrez les coulisses du futur cyberpunk d\'Abidjan.',
    type: 'motion_comic',
    releaseDate: '2026-08-01',
    featured: true
  },
  {
    id: 'teaser-3',
    title: 'Rencontre avec Awa Diallo & Kofi Mensah (Créateurs)',
    seriesId: 'kemet-legend',
    seriesTitle: 'La Légende de Kemet',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    thumbnailUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1200&q=80',
    duration: '04:30',
    viewsCount: 0,
    description: 'Les auteurs partagent leurs inspirations, le processus créatif et l\'importance de donner vie à des héros africains mémorables.',
    type: 'interview',
    releaseDate: '2026-08-10',
    featured: false
  }
];

export const INITIAL_PRESS_RELEASES: PressRelease[] = [
  {
    id: 'press-1',
    title: 'OZI déploie sa nouvelle version mobile v2.4.0 et son Studio Créateur Cloud',
    slug: 'ozi-deploie-nouvelle-version-mobile-et-studio-cloud',
    date: '2026-08-25',
    category: 'Actualités & Tech',
    summary: 'La plateforme panafricaine de webtoons OZI lance sa nouvelle version mobile et son infrastructure de publication unifiée avec synchronisation Firestore temps réel.',
    content: `Abidjan / Dakar / Paris — OZI annonce aujourd'hui une étape majeure dans son développement avec la mise en ligne de sa vitrine officielle et le déploiement de sa version APK 2.4.0 optimisée.
    
Grâce à une architecture ultra-légère, l'application permet une lecture instantanée, même avec une connectivité réseau modérée, répondant ainsi aux exigences des lecteurs sur l'ensemble du continent et de la diaspora.

"Notre mission est de donner aux scénaristes et illustrateurs africains une vitrine mondiale et une juste rémunération de leur travail", déclare l'équipe fondatrice d'OZI.

Les nouveautés incluent :
- Nouveau mode lecteur vertical continu avec préchargement
- Gestionnaire de téléchargement hors-ligne des chapitres
- Système de synchronisation instantanée avec le Studio Créateur
- Réduction de 40% de la consommation de données mobiles.`,
    author: 'Direction de la Communication OZI',
    imageUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
    readTime: '3 min'
  },
  {
    id: 'press-3',
    title: 'Carnet de Création : Comment est né l\'univers épique de « La Légende de Kemet »',
    slug: 'carnet-de-creation-la-legende-de-kemet',
    date: '2026-08-18',
    category: 'Carnet de Création',
    summary: 'Découvrez les coulisses scénaristiques, les recherches iconographiques et les premiers croquis du sceptre d\'Orishas avec Kofi Mensah et Awa Diallo.',
    content: `Comment réinventer la mythologie et les légendes des pharaons noirs et des dieux d'ébène dans un format webtoon ultra-dynamique ?
    
Dans ce carnet de création exclusif, les auteurs reviennent sur 18 mois de travail acharné :
1. La recherche documentaire sur les mythes de Kemet et les traditions orales sahéliennes.
2. Le travail des couleurs : des ocres chauds aux magies astrales violettes et dorées.
3. La découpe des cases pensée spécialement pour le défilement vertical sur écran de téléphone.

"Nous voulions que chaque case claque comme un tableau tout en conservant le rythme d'un Shonen moderne."`,
    author: 'Awa Diallo & Kofi Mensah',
    imageUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80',
    readTime: '5 min'
  },
  {
    id: 'press-2',
    title: 'Partenariat stratégique : 12 nouveaux studios d\'animation et de BD rejoignent OZI',
    slug: 'partenariat-12-nouveaux-studios-rejoignent-ozi',
    date: '2026-07-28',
    category: 'Partenariat',
    summary: 'Des collectifs d\'artistes de Côte d\'Ivoire, du Sénégal, du Cameroun et du Nigéria signent un accord exclusif de distribution avec la plateforme OZI.',
    content: `Le catalogue d'OZI s'enrichit de plus de 40 nouvelles séries inédites et motion comics prévus pour l'automne 2026. Ce partenariat assure aux artistes un accompagnement éditorial, des traductions multilingues et un partage de revenus direct à hauteur de 70%.

Les créateurs bénéficient d'un accès complet au grand écran d'administration d'OZI pour programmer la parution de leurs chapitres et échanger avec leur communauté de lecteurs.`,
    author: 'Service Éditorial OZI',
    imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
    readTime: '2 min'
  },
  {
    id: 'press-4',
    title: 'Interview : Tidiane Traoré dévoile l\'ambiance visuelle de « Neo-Abidjan 2088 »',
    slug: 'interview-tidiane-traore-neo-abidjan',
    date: '2026-07-12',
    category: 'Interview Auteur',
    summary: 'Entre lagune électrique, taxis volants et gratte-ciels néons du Plateau, le dessinateur ivoirien nous plonge dans sa vision cyberpunk de l\'Afrique de demain.',
    content: `Le style visuel de Neo-Abidjan 2088 a immédiatement conquis les lecteurs d'OZI.
    
"Abidjan a toujours été une ville en effervescence, lumineuse et festive. Projeter cette énergie en 2088 avec des câbles cybernétiques, des marchés flottants et des hackers en wax était une évidence", confie Tidiane.

Retrouvez dans cet article une série de planches préparatoires exclusives et les concepts d'armures biotechnologiques.`,
    author: 'Rédaction OZI Magazine',
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
    readTime: '4 min'
  }
];

export const INITIAL_MEDIA_KIT: MediaKitAsset[] = [
  {
    id: 'asset-logo-svg',
    name: 'Logo OZI Officiel Vectoriel (Pack Gold & Obsidian)',
    category: 'Logos Officiels',
    format: 'SVG',
    resolution: 'Vectoriel infini',
    fileSize: '1.2 Mo',
    previewUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=400&q=80',
    downloadUrl: '#'
  },
  {
    id: 'asset-press-kit-pdf',
    name: 'Dossier de Presse Complet OZI 2026 (Chiffres & Vision)',
    category: 'Charte Graphique',
    format: 'PDF',
    resolution: '300 DPI Print Ready',
    fileSize: '8.4 Mo',
    previewUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=400&q=80',
    downloadUrl: '#'
  },
  {
    id: 'asset-series-posters',
    name: 'Pack Affiches & Bannières Séries Phares (Kemet, Neo-Abidjan)',
    category: 'Affiches Séries HD',
    format: 'ZIP',
    resolution: '4K Ultra-HD',
    fileSize: '45.0 Mo',
    previewUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=400&q=80',
    downloadUrl: '#'
  },
  {
    id: 'asset-app-screens',
    name: 'Captures d\'Écran Application Mobile Android & PWA',
    category: 'Captures Écran App',
    format: 'PNG HD',
    resolution: '1080 x 2400 px',
    fileSize: '12.8 Mo',
    previewUrl: 'https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=400&q=80',
    downloadUrl: '#'
  }
];

export const INITIAL_APP_VERSION: AppVersionInfo = {
  version: 'v2.4.1',
  buildNumber: 2041,
  releaseDate: '2026-09-01',
  apkDownloadUrl: 'https://ozibd.net/ozi-reader.apk',
  apkSizeMb: 15.2,
  minAndroidVersion: 'Android 6.0 (Marshmallow) ou supérieur',
  checksumSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
  isForceUpdateRequired: false,
  pwaUrl: './',
  webAppUrl: './',
  downloadUrl: 'https://ozibd.net/ozi-reader.apk',
  changelog: [
    '✨ Nouvelle icône d\'application officielle haute définition intégrée',
    '⚡ Mode lecteur plein écran ultra-rapide avec préchargement intelligent',
    '📥 Support du téléchargement hors-ligne des chapitres favoris',
    '🔄 Synchronisation temps réel avec Firestore (euphoric-sector-gtvkm)',
    '🌙 Mode nuit OLED à contraste dynamique',
    '🔒 Système de sécurité renforcé et consommation de données optimisée'
  ],
  downloadsCount: 0
};

export const INITIAL_ANALYTICS: AnalyticsOverview = {
  totalReads: 0,
  totalUsers: 0,
  apkDownloads: 0,
  creatorEarningsCfa: 0,
  seriesCount: 0,
  chaptersPublished: 0,
  activeReadersToday: 0,
  averageRating: 0,
  dailyViewsHistory: [],
  userGrowthHistory: [],
  revenueHistory: []
};

export const DEFAULT_ADMIN_USER: AdminUser = {
  email: 'wilfriedcrea@gmail.com',
  name: 'Wilfried Créa',
  role: 'Super Admin',
  permissions: [
    'series:crud',
    'chapters:editor',
    'moderation:manage',
    'monetization:manage',
    'creators:payout',
    'firestore:direct_sync',
    'apk:deploy',
    'users:manage',
    'ads:manage',
    'storage:lws'
  ],
  lastLogin: '2026-08-28T11:20:00Z',
  is2FAEnabled: true
};

export const DEFAULT_ADMIN_CREDENTIALS = {
  allowedUsernames: ['admin', 'wilfriedcrea@gmail.com'],
  defaultPasswordHash: ''
};

export const INITIAL_USERS: import('../types').UserAccount[] = [
  {
    id: 'usr-001',
    email: 'wilfriedcrea@gmail.com',
    name: 'Wilfried Créa',
    avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
    role: 'w.s.k',
    coinsBalance: 0,
    isVip: true,
    isBanned: false,
    country: 'Côte d\'Ivoire',
    joinedAt: '2025-01-01T00:00:00Z',
    lastActiveAt: '2026-08-28T11:21:00Z',
    readChaptersCount: 0,
    unlockedSeriesCount: 0
  }
];

export const INITIAL_COIN_TRANSACTIONS: import('../types').CoinTransaction[] = [];

export const INITIAL_ADS: import('../types').AdBanner[] = [
  {
    id: 'ad-001',
    title: 'Campagne Lancement Wave Mobile Money',
    advertiserName: 'Wave CI & SN',
    placement: 'hero_home',
    imageUrl: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=1200&q=80',
    redirectUrl: 'https://wave.com/fr/',
    startDate: '2026-08-01',
    expiryDate: '2026-10-31',
    isActive: true,
    impressions: 0,
    clicks: 0,
    priority: 1
  },
  {
    id: 'ad-002',
    title: 'Festival International du Manga d\'Abidjan (FIMA)',
    advertiserName: 'FIMA Studio',
    placement: 'interstitial_chapter',
    imageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80',
    redirectUrl: 'https://fima-africa.org',
    startDate: '2026-08-15',
    expiryDate: '2026-09-30',
    isActive: true,
    impressions: 0,
    clicks: 0,
    priority: 2
  },
  {
    id: 'ad-003',
    title: 'Concours Jeunes Auteurs & Dessinateurs OZI 2026',
    advertiserName: 'OZI Foundation',
    placement: 'footer_banner',
    imageUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
    redirectUrl: '#creators',
    startDate: '2026-08-01',
    expiryDate: '2026-12-31',
    isActive: true,
    impressions: 0,
    clicks: 0,
    priority: 3
  }
];

export const INITIAL_LWS_FILES: import('../types').LwsStorageFile[] = [
  {
    name: 'cover_kemet_hd.webp',
    path: 'htdocs/uploads/covers/cover_kemet_hd.webp',
    directory: 'covers',
    size: 245000,
    sizeFormatted: '239 Ko',
    mimeType: 'image/webp',
    url: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80',
    uploadedAt: '2026-08-25T14:30:00Z'
  },
  {
    name: 'banner_neo_abidjan.webp',
    path: 'htdocs/uploads/banners/banner_neo_abidjan.webp',
    directory: 'banners',
    size: 480000,
    sizeFormatted: '468 Ko',
    mimeType: 'image/webp',
    url: 'https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1600&q=80',
    uploadedAt: '2026-08-26T11:15:00Z'
  },
  {
    name: 'kemet_ch1_p01.webp',
    path: 'htdocs/uploads/chapters/kemet-legend/ch_1/kemet_ch1_p01.webp',
    directory: 'chapters',
    size: 190000,
    sizeFormatted: '185 Ko',
    mimeType: 'image/webp',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80',
    uploadedAt: '2026-08-20T09:00:00Z'
  },
  {
    name: 'ost_epic_battle_kemet.mp3',
    path: 'htdocs/uploads/audio/ost_epic_battle_kemet.mp3',
    directory: 'audio',
    size: 4850000,
    sizeFormatted: '4.62 Mo',
    mimeType: 'audio/mpeg',
    url: 'https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3?filename=epic-cinematic-trailer-113981.mp3',
    uploadedAt: '2026-08-22T16:40:00Z'
  }
];

export const INITIAL_MONETIZATION: MonetizationSettings = {
  currency: 'XOF',
  coinRateXof: 5, // 1 Coin = 5 FCFA
  creatorRevenueSharePercent: 70,
  vipMonthlyPriceXof: 2900,
  freeChaptersThreshold: 3,
  defaultPaidChapterCoins: 15,
  totalPlatformRevenueXof: 0,
  totalPaidToCreatorsXof: 0,
  supportedPaymentGateways: [
    {
      id: 'gateway-wave',
      name: 'Wave Mobile Money',
      provider: 'Wave',
      countries: ['Sénégal', 'Côte d\'Ivoire', 'Mali', 'Burkina Faso'],
      isActive: true,
      feePercent: 1.0
    },
    {
      id: 'gateway-orange',
      name: 'Orange Money Afrique',
      provider: 'Orange Money',
      countries: ['Côte d\'Ivoire', 'Sénégal', 'Cameroun', 'Mali', 'Guinée', 'RDC'],
      isActive: true,
      feePercent: 1.5
    },
    {
      id: 'gateway-mtn',
      name: 'MTN MoMo',
      provider: 'MTN Mobile Money',
      countries: ['Côte d\'Ivoire', 'Ghana', 'Bénin', 'Cameroun', 'Congo'],
      isActive: true,
      feePercent: 1.5
    },
    {
      id: 'gateway-moov',
      name: 'Moov Africa Flooz',
      provider: 'Moov Money',
      countries: ['Togo', 'Bénin', 'Côte d\'Ivoire', 'Gabon'],
      isActive: true,
      feePercent: 1.5
    },
    {
      id: 'gateway-stripe',
      name: 'Cartes Visa / Mastercard / Stripe',
      provider: 'Carte Bancaire / Stripe',
      countries: ['International', 'France', 'Belgique', 'Canada', 'USA'],
      isActive: true,
      feePercent: 2.9
    }
  ],
  coinPacks: [
    {
      id: 'pack-starter',
      name: 'Pack Découverte',
      coins: 100,
      bonusCoins: 0,
      priceXof: 500,
      priceEur: 0.80,
      isPopular: false
    },
    {
      id: 'pack-adventurer',
      name: 'Pack Aventure',
      coins: 300,
      bonusCoins: 30,
      priceXof: 1500,
      priceEur: 2.30,
      isPopular: true,
      badge: 'Le + Choisi'
    },
    {
      id: 'pack-binge',
      name: 'Pack Marathoneur',
      coins: 700,
      bonusCoins: 120,
      priceXof: 3500,
      priceEur: 5.30,
      isPopular: false
    },
    {
      id: 'pack-legend',
      name: 'Pack Légende OZI',
      coins: 1500,
      bonusCoins: 400,
      priceXof: 7500,
      priceEur: 11.50,
      isPopular: false,
      badge: '+26% Bonus'
    }
  ]
};

export const INITIAL_CREATOR_PAYOUTS: CreatorPayout[] = [];

export const INITIAL_REPORTED_COMMENTS: ReportedComment[] = [];

export const INITIAL_MODERATION_LOGS: ModerationLog[] = [];

export const INITIAL_HERO_SLIDES: HomeHeroSlide[] = [
  {
    id: 'slide-kamina',
    title: 'Kamina',
    imageUrl: '/assets/aistudio/Sans_titre-3_b6d37864.png',
    logoUrl: '/images/kamina-logo.svg',
    formatStatus: 'WEBTOON • EN COURS',
    synopsis: "Dans un monde dystopique aux confins de la magie ancestrale et de la technologie occulte, une jeune guerrière se dresse seule contre l'ordre corrompu pour briser les chaînes du destin.",
    buttonText: 'Voir le manhwa',
    seriesId: 'arcane-zaun-abidjan',
    active: true,
    order: 1,
    gradientOverlay: 'cinematic',
    createdAt: '2026-08-20T10:00:00Z'
  },
  {
    id: 'slide-arcane',
    title: 'Arcane : Les Flammes de la Lagune',
    imageUrl: 'https://images.unsplash.com/photo-1515260268569-9271009adfdb?auto=format&fit=crop&w=1920&q=85',
    logoUrl: '/images/arcane-logo.svg',
    formatStatus: 'WEBTOON • EN COURS',
    synopsis: "Entre la haute-ville scintillante de Piltover et les souterrains brumeux de Zaun, deux sœurs séparées par le destin se livrent une guerre fratricide impitoyable.",
    buttonText: 'Voir le manhwa',
    seriesId: 'arcane-zaun-abidjan',
    active: true,
    order: 2,
    gradientOverlay: 'cinematic',
    createdAt: '2026-08-22T10:00:00Z'
  },
  {
    id: 'slide-dakar',
    title: 'Dakar Street Racers',
    imageUrl: 'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1920&q=85',
    logoUrl: '/images/dakar-logo.svg',
    formatStatus: 'WEBTOON • EN COURS',
    synopsis: "Sur la corniche de Dakar et dans les ruelles animées de la Médina, des pilotes clandestins s'affrontent dans des courses effrénées au volant de bolides hybrides customisés.",
    buttonText: 'Voir le manhwa',
    seriesId: 'dakar-drift',
    active: true,
    order: 3,
    gradientOverlay: 'cinematic',
    createdAt: '2026-08-25T10:00:00Z'
  }
];


