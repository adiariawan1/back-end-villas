// Exact downloaded Figma static assets (no temporary Figma URLs)
export const ASSETS = {
  heroVilla: '/assets/figma/952c532d518d1f51.png',
  aboutVilla: '/assets/figma/5ab3568d1f5abc57.png',
  bookingVilla: '/assets/figma/3f3d8e60d039138d.png',
  restaurantPrimary: '/assets/figma/146451639d894b9e.png',
  restaurantSecondary: '/assets/figma/3fce92bc881eb968.png',
  spaPrimary: '/assets/figma/9dd1cae69f5975cb.png',
  spaSecondary: '/assets/figma/f16df4adede59d6f.png',
  rentalPrimary: '/assets/figma/ff9c23f870cf6cfa.png',
  rentalSecondary: '/assets/figma/8998dc8249fee4dd.png',
  dishFriedRice: '/assets/figma/2e971fd58e5afdd1.png',
  dishSatay: '/assets/figma/6f22e9f89b2eddd2.png',
  dishGadoGado: '/assets/figma/53e7608f07b9cade.png',
  dishFriedNoodles: '/assets/figma/656c27a19ae9f15e.png',
  iconUser: '/assets/figma/3cd3f372cf4fdba5.svg',
  iconSearch: '/assets/figma/bc0ccad396711d14.svg',
  iconSearchAlt: '/assets/figma/642292e3da95ee22.svg',
  iconChevronDown: '/assets/figma/2d67cf14eec62527.svg',
  iconCalendar: '/assets/figma/1088468e2267aa69.svg',
  iconSuccess: '/assets/figma/5eb6689af013f454.svg',
  iconMapPin: '/assets/figma/b74b1075ce60eb74.svg',
  iconMessageCircle: '/assets/figma/373e9481e6b1cf84.svg',
  iconPhone: '/assets/figma/6edbfef030c4e190.svg',
  iconMail: '/assets/figma/dc8e25c7025e1491.svg',
  iconPlaceholder: '/assets/figma/0b8d47329e6acb7d.svg',
};

export const VILLA_CONTACT = {
  brand: 'MARSALANE BY BUKIT VISTA',
  email: 'pr@bukitvistabali.com',
  phoneDisplay: '+6285337582425',
  phoneWa: '6285337582425',
  addressLine1: 'Jl. Babadan, Pererenan, Kec. Mengwi,',
  addressLine2: 'Kabupaten Badung, Bali, Indonesia.',
  fullAddress: 'Jl. Babadan, Pererenan, Kec. Mengwi, Kabupaten Badung, Bali, Indonesia.',
};

export const CATEGORY_CONFIG = {
  restaurant: {
    key: 'restaurant',
    route: '/restaurants',
    navLabel: 'Restaurant',
    breadcrumbLabel: 'Restaurant',
    title: 'OUR RESTAURANTS',
    subtitle:
      'Explore partner dining options for your stay at MARSALANE BY BUKIT VISTA. Browse by cuisine and find a meal to suit your day.',
    searchPlaceholder: 'Search restaurants',
    searchIcon: ASSETS.iconSearch,
    bandClass: 'section-band--blue50',
    filters: [
      { label: 'All', variant: 'outline' },
      { label: 'Indonesia', variant: 'lime' },
      { label: 'Internasional', variant: 'outline' },
    ],
    detailAboutHeading: 'About the restaurant',
    detailInfoHeading: 'Dining & specialties',
    detailInfoLabels: ['Cuisine type', 'Dining experience', 'Food specialties'],
    defaultPhotos: [
      ASSETS.restaurantPrimary,
      ASSETS.restaurantSecondary,
      ASSETS.restaurantPrimary,
      ASSETS.restaurantSecondary,
    ],
    matchCategory: (kat = '') => /restaur|restoran|dining|cafe|food/i.test(kat),
  },
  spa: {
    key: 'spa',
    route: '/spa',
    navLabel: 'Spa',
    breadcrumbLabel: 'Spa',
    title: 'OUR SPA PARTNERS',
    subtitle:
      'Browse spa partners for your stay at MARSALANE BY BUKIT VISTA. Partner information and treatment categories are curated for your stay.',
    searchPlaceholder: 'Search spa partners',
    searchIcon: ASSETS.iconSearchAlt,
    bandClass: 'section-band--blue50',
    filters: [
      { label: 'All', variant: 'outline' },
      { label: 'Massage & Beauty', variant: 'outline' },
      { label: 'Day Spa & Beauty', variant: 'lime' },
      { label: 'Therapeutic Massage', variant: 'outline' },
      { label: 'Massage & Wellness', variant: 'lime' },
      { label: 'Massage & Body Care', variant: 'outline' },
      { label: 'Day Spa & Massage', variant: 'lime' },
    ],
    detailAboutHeading: 'About the spa',
    detailInfoHeading: 'Treatments & specialties',
    detailInfoLabels: ['Treatment categories', 'Spa experience', 'Signature treatments'],
    defaultPhotos: [
      ASSETS.spaPrimary,
      ASSETS.spaSecondary,
      ASSETS.spaPrimary,
      ASSETS.spaSecondary,
    ],
    matchCategory: (kat = '') => /spa|wellness|massage/i.test(kat),
  },
  rental: {
    key: 'rental',
    route: '/rental',
    navLabel: 'Rental',
    breadcrumbLabel: 'Rental',
    title: 'VEHICLE RENTALS',
    subtitle:
      'Browse rental partners for your stay at MARSALANE BY BUKIT VISTA. Explore Pererenan and Canggu at your own pace.',
    searchPlaceholder: 'Search rental providers',
    searchIcon: ASSETS.iconSearchAlt,
    bandClass: 'section-band--green',
    filters: [
      { label: 'All', variant: 'outline' },
      { label: 'Scooter & Motorbike', variant: 'outline' },
      { label: 'Motorbike Rental', variant: 'outline' },
      { label: 'Scooter Rental', variant: 'outline' },
    ],
    detailAboutHeading: 'About the rental provider',
    detailInfoHeading: 'Vehicles & rental details',
    detailInfoLabels: ['Motorbike / car information', 'Vehicle types', 'Rental details'],
    defaultPhotos: [
      ASSETS.rentalPrimary,
      ASSETS.rentalSecondary,
      ASSETS.rentalPrimary,
      ASSETS.rentalSecondary,
    ],
    matchCategory: (kat = '') => /rental|vehicle|scooter|motorbike|transport/i.test(kat),
  },
};

// Exact menu items from Figma Menu Desktop (73:1594) + Drinks & Snacks tabs
export const SAMPLE_MENU = {
  Food: [
    {
      id: 'dish-fried-rice',
      name: 'Village Fried Rice',
      description: 'Spiced fried rice with a fried egg, chicken satay, pickles, and crackers.',
      price: 65000,
      image: ASSETS.dishFriedRice,
    },
    {
      id: 'dish-satay',
      name: 'Chicken Satay',
      description: 'Grilled chicken satay with peanut sauce, rice cakes, and fresh pickles.',
      price: 75000,
      image: ASSETS.dishSatay,
    },
    {
      id: 'dish-gado-gado',
      name: 'Vegetable Peanut Salad',
      description: 'Fresh vegetables, tofu, tempeh, and egg with savory peanut sauce.',
      price: 55000,
      image: ASSETS.dishGadoGado,
    },
    {
      id: 'dish-fried-noodles',
      name: 'Javanese Fried Noodles',
      description: 'Soy sauce fried noodles with chicken, vegetables, egg, and fried shallots.',
      price: 60000,
      image: ASSETS.dishFriedNoodles,
    },
  ],
  Drinks: [
    {
      id: 'drink-coconut',
      name: 'Young Bali Coconut',
      description: 'Chilled whole young coconut served fresh with lime wedge.',
      price: 35000,
      image: ASSETS.restaurantSecondary,
    },
    {
      id: 'drink-latte',
      name: 'Iced Kintamani Latte',
      description: 'Single-origin Balinese espresso poured over oat or dairy milk.',
      price: 45000,
      image: ASSETS.restaurantPrimary,
    },
  ],
  Snacks: [
    {
      id: 'snack-pisang',
      name: 'Crispy Bali Banana',
      description: 'Golden fried banana served with palm sugar drizzle and grated coconut.',
      price: 40000,
      image: ASSETS.dishGadoGado,
    },
    {
      id: 'snack-springrolls',
      name: 'Vegetable Spring Rolls',
      description: 'Crisp hand-rolled spring rolls with sweet chili dipping sauce.',
      price: 45000,
      image: ASSETS.dishSatay,
    },
  ],
};

function cleanSpecsWithoutWa(spec = '') {
  return String(spec || '')
    .split('|')
    .map((s) => s.trim())
    .filter((s) => s && !/^WA\s*:/i.test(s))
    .join(' | ');
}

export function extractSubCategory(service, categoryKey) {
  if (service.subCategory) return service.subCategory;
  const spec = cleanSpecsWithoutWa(service.spesialisasi_fasilitas || '');
  if (spec.includes('|')) {
    return spec.split('|')[0].trim();
  }
  const firstSegment = spec.split(',')[0]?.trim();
  if (firstSegment && firstSegment.length <= 36) return firstSegment;
  if (categoryKey === 'restaurant') return 'Internasional';
  if (categoryKey === 'spa') return 'Massage & Wellness';
  return 'Scooter & Motorbike';
}

export function extractSpecialtyParts(service, categoryKey) {
  const spec = cleanSpecsWithoutWa(service.spesialisasi_fasilitas || '');
  const defaults =
    categoryKey === 'restaurant'
      ? [
          spec || 'Curated international & local dishes',
          'Warm tropical open-air dining curated for MARSALANE guests.',
          'Fresh seasonal specialties and chef signature selections.',
        ]
      : categoryKey === 'spa'
        ? [
            spec || 'Balinese massage & wellness treatments',
            'Calm, restorative treatment rooms designed for unhurried relaxation.',
            'Traditional Balinese massage, aromatherapy, and herbal rituals.',
          ]
        : [
            spec || 'Well-maintained automatic scooters and touring motorbikes',
            'Daily and weekly options tailored for exploring Pererenan and Canggu.',
            'Direct delivery to MARSALANE BY BUKIT VISTA with helmets included.',
          ];
  if (spec.includes('|')) {
    const parts = spec.split('|').map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 4) return [parts[1], parts[2], parts[3]];
    if (parts.length === 3) return parts;
    if (parts.length === 2) return [parts[0], parts[1], defaults[2]];
    if (parts.length === 1) return [parts[0], defaults[1], defaults[2]];
  }
  return defaults;
}
