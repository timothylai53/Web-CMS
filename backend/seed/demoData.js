/**
 * DEMO DATA FOR LOCAL USE ONLY.
 * Fictional caterers, customers and reviews so the storefront isn't empty during
 * development and demos. Remove before any real launch: these reviews are not real.
 */

const photo = (id, width = 800) => `https://images.unsplash.com/photo-${id}?w=${width}&q=70`;

const P = {
  buffet: '1555244162-803834f70033',
  beefPlate: '1504674900247-0877df9cc836',
  healthyBowl: '1546069901-ba9599a7e63c',
  fineDining: '1414235077428-338989a2e8c0',
  saladBowl: '1512621776951-a57141f2eefd',
  greenSalad: '1540189549336-e6e99c3679fe',
  cake: '1565958011703-44f9829ba187',
  avocadoEgg: '1482049016688-2d3e1b311543',
  grillPlatter: '1476224203421-9ac39bcb3327',
  curries: '1585937421612-70a008356fbe',
  dumplings: '1563245372-f21724e3856d',
  orangeChicken: '1525755662778-989d0524087e',
  salmon: '1519708227418-c8fd9a32b7a2',
  pancakes: '1567620905732-2d1ec7ab7445',
  meatballs: '1529042410759-befb1204b468',
  pavBhaji: '1606491956689-2ea866880c84',
  samosa: '1601050690597-df0568f70950',
  biryani: '1631515243349-e0cb75fb8d3a',
  mixedSalad: '1505253716362-afaea1d3d1af',
  salmonFine: '1467003909585-2f8a72700288',
  prawnRice: '1559847844-5315695dadae',
  chef: '1551218808-94e220e084d2'
};

const weekdayHours = (open, close, days) => Object.fromEntries(days.map(day => [day, { open, close }]));
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const NO_FRIDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Saturday', 'Sunday'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export const DEMO_PASSWORD = 'demo12345';

export const DEMO_CUSTOMERS = [
  { username: 'aisyah', email: 'aisyah@demo.caterflow.local', fullName: 'Aisyah Rahman', phone: '012-3344556' },
  { username: 'daniel', email: 'daniel@demo.caterflow.local', fullName: 'Daniel Tan', phone: '016-2233445' },
  { username: 'priya', email: 'priya@demo.caterflow.local', fullName: 'Priya Nair', phone: '017-5566778' },
  { username: 'hafiz', email: 'hafiz@demo.caterflow.local', fullName: 'Hafiz Ismail', phone: '019-8877665' }
];

// Extra content for the original seeded provider (no reviews: shows the "New" state)
export const BASE_PROVIDER_EXTRAS = {
  address: '123 Jalan Ampang, Kuala Lumpur, Wilayah Persekutuan',
  aboutUs: 'Family-run caterer serving buffets for offices, birthdays and small weddings around the Klang Valley since 2015.',
  logo: photo(P.chef, 300),
  banner: photo(P.grillPlatter, 1400),
  gallery: [photo(P.grillPlatter), photo(P.meatballs)],
  packages: [
    { name: 'Classic Buffet', description: 'Two rice options, four lauk, dessert and drinks for everyday events.', price: 22, minPax: 50, maxPax: 500, category: 'standard', image: photo(P.grillPlatter) },
    { name: 'Party Platter Set', description: 'Finger food and mains for birthdays and open houses.', price: 28, minPax: 30, maxPax: 200, category: 'premium', image: photo(P.meatballs) }
  ],
  foods: [
    { name: 'Nasi Putih', category: 'rice' },
    { name: 'Ayam Goreng Berempah', category: 'main' },
    { name: 'Bebola Daging', category: 'main', image: photo(P.meatballs, 400) },
    { name: 'Sayur Campur', category: 'side' },
    { name: 'Air Sirap', category: 'drink' },
    { name: 'Agar-agar', category: 'dessert' }
  ]
};

export const DEMO_CATERERS = [
  {
    user: {
      username: 'dapurmaklong', email: 'maklong@demo.caterflow.local', fullName: 'Rohani Abdullah', phone: '013-2221100',
      businessName: 'Dapur Mak Long',
      address: 'No. 8, Jalan Kenari 3, Seksyen 7, Shah Alam, Selangor',
      aboutUs: 'Authentic Malay kenduri cooking passed down three generations. From nikah ceremonies to 1,000-guest weddings, we cook every pot of rendang the slow way, and everything is halal.',
      logo: photo(P.biryani, 300), banner: photo(P.buffet, 1400),
      gallery: [photo(P.buffet), photo(P.biryani), photo(P.prawnRice), photo(P.beefPlate)],
      operatingDays: NO_FRIDAY, operatingHours: weekdayHours('08:00', '20:00', NO_FRIDAY)
    },
    packages: [
      { name: 'Kenduri Klasik', description: 'Nasi minyak, rendang daging, ayam masak merah, dalca and acar. Our most-booked wedding menu.', price: 18, minPax: 100, maxPax: 1000, category: 'standard', image: photo(P.buffet), discountEnabled: true, discountMinPax: 300, discountedPrice: 16, waitersAvailable: true, waiterQuantity: 6, waiterFee: 80 },
      { name: 'Majlis Nikah Set', description: 'Fixed-price set for an intimate nikah of up to 300 guests, with canopy-side serving.', price: 4500, minPax: 300, maxPax: 400, category: 'premium', image: photo(P.biryani), isLumpSumPackage: true, discountedPrice: 14 },
      { name: 'Jamuan Pejabat', description: 'Office lunch buffet with nasi beriani, two lauk, and teh tarik.', price: 22, minPax: 30, maxPax: 200, category: 'basic', image: photo(P.prawnRice) }
    ],
    foods: [
      { name: 'Nasi Minyak', category: 'rice', image: photo(P.biryani, 400) },
      { name: 'Nasi Beriani', category: 'rice' },
      { name: 'Rendang Daging', category: 'main', image: photo(P.beefPlate, 400) },
      { name: 'Ayam Masak Merah', category: 'main' },
      { name: 'Udang Sambal Petai', category: 'main', image: photo(P.prawnRice, 400) },
      { name: 'Dalca Sayur', category: 'side' },
      { name: 'Acar Buah', category: 'side' },
      { name: 'Teh Tarik', category: 'drink' },
      { name: 'Sirap Bandung', category: 'drink' },
      { name: 'Puding Roti', category: 'dessert' },
      { name: 'Kuih Muih Tradisional', category: 'dessert' }
    ],
    reviews: [
      { rating: 5, comment: 'Rendang was the talk of the wedding. Mak Long\'s team arrived early and kept the buffet full until the last guest.' },
      { rating: 5, comment: 'Served 600 guests at our kenduri with zero drama. Nasi minyak was fragrant and the portions were generous.' },
      { rating: 4, comment: 'Very tasty food and fair price. Setup started 20 minutes late but they caught up quickly.' },
      { rating: 5, comment: 'Booked the Majlis Nikah set. Everything felt homely, like family cooking. Highly recommend.' },
      { rating: 4, comment: 'Good office lunch option. Teh tarik a bit sweet for my taste, but colleagues loved it.' },
      { rating: 5, comment: 'Second time using them. Consistent quality, friendly workers, clean up done properly.' }
    ],
    // Work still in progress, so the seller portal has something to act on in a demo.
    // `inDays` = event date from today; `bookedDaysAgo` = when the order or request came in.
    liveWork: {
      quotations: [
        { customer: 'aisyah', package: 'Kenduri Klasik', inDays: 24, bookedDaysAgo: 1, guests: 450, eventType: 'Wedding', eventTime: '12:00', location: 'Dewan Seri Cempaka, Shah Alam', foods: ['Nasi Minyak', 'Rendang Daging', 'Ayam Masak Merah', 'Dalca Sayur', 'Acar Buah'], drinks: ['Sirap Bandung'], cakes: ['Puding Roti'], notes: 'Bride\'s side is vegetarian-friendly, please add one more sayur dish. Serving from 12pm to 4pm.' },
        { customer: 'hafiz', package: 'Jamuan Pejabat', inDays: 15, bookedDaysAgo: 0, guests: 80, eventType: 'Corporate lunch', eventTime: '13:00', location: 'Menara KLK, Petaling Jaya', foods: ['Nasi Beriani', 'Ayam Masak Merah', 'Dalca Sayur'], drinks: ['Teh Tarik'], cakes: [], notes: 'Need it set up by 12:30 in the level 12 pantry.' },
        { customer: 'priya', package: 'Kenduri Klasik', inDays: 30, bookedDaysAgo: 3, guests: 150, eventType: 'Engagement', eventTime: '19:00', location: 'Taman Tun Dr Ismail, Kuala Lumpur', foods: ['Nasi Minyak', 'Rendang Daging', 'Udang Sambal Petai'], drinks: ['Sirap Bandung'], cakes: ['Kuih Muih Tradisional'], notes: '', status: 'quoted', quotedAmount: 2850, message: 'Thank you for considering Dapur Mak Long. This covers food, serving staff and setup for 150 guests.' }
      ],
      orders: [
        { customer: 'daniel', package: 'Jamuan Pejabat', inDays: 10, bookedDaysAgo: 0, guests: 50, status: 'pending', paymentStatus: 'pending', notes: 'Less spicy please, some colleagues are not used to chilli.' },
        { customer: 'aisyah', package: 'Majlis Nikah Set', inDays: 18, bookedDaysAgo: 2, status: 'confirmed', paymentStatus: 'pending_verification', notes: 'Bank transfer made from Maybank, reference AISYAH-NIKAH.' },
        { customer: 'hafiz', package: 'Kenduri Klasik', inDays: 3, bookedDaysAgo: 0, guests: 300, status: 'confirmed', paymentStatus: 'paid', notes: 'Kenduri for my parents\' 40th anniversary.' },
        { customer: 'priya', package: 'Jamuan Pejabat', inDays: 6, bookedDaysAgo: 4, guests: 60, status: 'preparing', paymentStatus: 'paid', deliveryStatus: 'preparing', notes: '' }
      ]
    }
  },
  {
    user: {
      username: 'goldendragon', email: 'goldendragon@demo.caterflow.local', fullName: 'Leong Wai Kit', phone: '012-8800123',
      businessName: 'Golden Dragon Banquet',
      address: '22, Jalan SS2/64, Petaling Jaya, Selangor',
      aboutUs: 'Muslim-friendly Chinese banquet catering for corporate dinners, birthdays and Chinese New Year gatherings. No pork, no lard, and round-table service.',
      logo: photo(P.dumplings, 300), banner: photo(P.orangeChicken, 1400),
      gallery: [photo(P.orangeChicken), photo(P.dumplings), photo(P.prawnRice)],
      operatingDays: ALL_DAYS, operatingHours: weekdayHours('10:00', '22:00', ALL_DAYS)
    },
    packages: [
      { name: '8-Course Banquet Table', description: 'Eight courses per table of 10: cold dish, soup, steamed fish, prawns, chicken, vegetables, fried rice and dessert.', price: 1288, minPax: 10, maxPax: 10, category: 'deluxe', image: photo(P.orangeChicken), isLumpSumPackage: true, discountedPrice: 0, waitersAvailable: true, waiterQuantity: 2, waiterFee: 100 },
      { name: 'Dim Sum Party Platter', description: 'Steamed and fried dim sum with fried rice and Chinese tea for parties and office events.', price: 28, minPax: 20, maxPax: 300, category: 'standard', image: photo(P.dumplings) }
    ],
    foods: [
      { name: 'Yang Chow Fried Rice', category: 'rice' },
      { name: 'Sweet & Sour Chicken', category: 'main', image: photo(P.orangeChicken, 400) },
      { name: 'Steamed Siakap with Ginger', category: 'main' },
      { name: 'Butter Prawns', category: 'main', image: photo(P.prawnRice, 400) },
      { name: 'Steamed Chicken Dumplings', category: 'side', image: photo(P.dumplings, 400) },
      { name: 'Stir-fried Kailan', category: 'side' },
      { name: 'Chinese Tea', category: 'drink' },
      { name: 'Barley Lime', category: 'drink' },
      { name: 'Mango Pudding', category: 'dessert' }
    ],
    reviews: [
      { rating: 5, comment: 'Our company dinner for 12 tables went perfectly. Steamed fish was very fresh.' },
      { rating: 4, comment: 'Dim sum was great, though the fried items were less crispy after transport.' },
      { rating: 5, comment: 'Muslim-friendly Chinese food is hard to find. Our Malay and Chinese guests were all happy.' },
      { rating: 3, comment: 'Food was fine but the delivery came 40 minutes late. They apologised and gave a discount.' },
      { rating: 4, comment: 'Butter prawns were excellent. Would book again for CNY.' }
    ]
  },
  {
    user: {
      username: 'spiceroute', email: 'spiceroute@demo.caterflow.local', fullName: 'Kavitha Subramaniam', phone: '011-2345678',
      businessName: 'Spice Route Indian Catering',
      address: '15, Jalan Tengku Kelana, Little India, Klang, Selangor',
      aboutUs: 'South and North Indian catering, from traditional banana leaf feasts to Deepavali open houses. Our spices are ground fresh every morning.',
      logo: photo(P.samosa, 300), banner: photo(P.curries, 1400),
      gallery: [photo(P.curries), photo(P.pavBhaji), photo(P.samosa), photo(P.biryani)],
      operatingDays: ALL_DAYS, operatingHours: weekdayHours('07:00', '21:00', ALL_DAYS)
    },
    packages: [
      { name: 'Banana Leaf Feast', description: 'Rice, three vegetables, papadam, rasam and your choice of chicken or mutton, served on banana leaf.', price: 20, minPax: 50, maxPax: 800, category: 'standard', image: photo(P.curries), discountEnabled: true, discountMinPax: 200, discountedPrice: 18 },
      { name: 'Deepavali Open House', description: 'Festive buffet with biryani, curries, snacks and sweets, plus serving staff.', price: 26, minPax: 100, maxPax: 1000, category: 'premium', image: photo(P.biryani), waitersAvailable: true, waiterQuantity: 8, waiterFee: 75 }
    ],
    foods: [
      { name: 'Chicken Dum Biryani', category: 'rice', image: photo(P.biryani, 400) },
      { name: 'Jeera Rice', category: 'rice' },
      { name: 'Mutton Varuval', category: 'main' },
      { name: 'Chicken Tikka Masala', category: 'main', image: photo(P.curries, 400) },
      { name: 'Dhal Curry', category: 'side' },
      { name: 'Vegetable Samosa', category: 'side', image: photo(P.samosa, 400) },
      { name: 'Pav Bhaji', category: 'side', image: photo(P.pavBhaji, 400) },
      { name: 'Masala Tea', category: 'drink' },
      { name: 'Mango Lassi', category: 'drink' },
      { name: 'Gulab Jamun', category: 'dessert' }
    ],
    reviews: [
      { rating: 5, comment: 'Best mutton varuval I have had at any event. Guests went back for thirds.' },
      { rating: 5, comment: 'Deepavali open house for 400 people, flawless. The waiters were very polite.' },
      { rating: 4, comment: 'Biryani was excellent. Would have liked more vegetarian options.' },
      { rating: 5, comment: 'Banana leaf setup looked beautiful and authentic. Our foreign colleagues loved it.' },
      { rating: 4, comment: 'Great food, good value with the bulk discount.' },
      { rating: 5, comment: 'Samosas still crispy on arrival. Very professional team.' },
      { rating: 5, comment: 'Kavitha personally checked on our event. Will definitely book again.' }
    ]
  },
  {
    user: {
      username: 'greenleaf', email: 'greenleaf@demo.caterflow.local', fullName: 'Sarah Lim', phone: '018-7788990',
      businessName: 'Green Leaf Corporate Catering',
      address: 'Level 3, Menara Hijau, Jalan Tun Razak, Kuala Lumpur, Wilayah Persekutuan',
      aboutUs: 'Healthy, balanced meals for offices and wellness events. Calorie-counted menus, low sugar, and plenty of plant-based choices.',
      logo: photo(P.healthyBowl, 300), banner: photo(P.mixedSalad, 1400),
      gallery: [photo(P.healthyBowl), photo(P.saladBowl), photo(P.greenSalad), photo(P.avocadoEgg), photo(P.mixedSalad)],
      operatingDays: WEEKDAYS, operatingHours: weekdayHours('07:30', '17:30', WEEKDAYS)
    },
    packages: [
      { name: 'Healthy Office Lunch Box', description: 'Individually packed grain bowls with lean protein and fresh greens. Ideal for meetings and trainings.', price: 25, minPax: 20, maxPax: 500, category: 'basic', image: photo(P.healthyBowl) },
      { name: 'Wellness Buffet', description: 'Salad bar, grilled proteins, roasted vegetables and cold-pressed juices.', price: 32, minPax: 30, maxPax: 300, category: 'premium', image: photo(P.saladBowl), discountEnabled: true, discountMinPax: 100, discountedPrice: 29 }
    ],
    foods: [
      { name: 'Brown Rice', category: 'rice' },
      { name: 'Herbed Quinoa', category: 'rice' },
      { name: 'Grilled Lemon Chicken', category: 'main' },
      { name: 'Quinoa Power Bowl', category: 'main', image: photo(P.healthyBowl, 400) },
      { name: 'Avocado & Egg Salad', category: 'side', image: photo(P.avocadoEgg, 400) },
      { name: 'Roasted Vegetables', category: 'side' },
      { name: 'Garden Salad', category: 'side', image: photo(P.greenSalad, 400) },
      { name: 'Cold-pressed Orange Juice', category: 'drink' },
      { name: 'Infused Water', category: 'drink' },
      { name: 'Fresh Fruit Platter', category: 'dessert' }
    ],
    reviews: [
      { rating: 5, comment: 'Our team actually looks forward to Friday lunches now. Fresh and filling.' },
      { rating: 4, comment: 'Healthy and tasty. Portions slightly small for the men in our office.' },
      { rating: 5, comment: 'Wellness buffet for our 150-person townhall was a hit. Great presentation.' },
      { rating: 4, comment: 'Reliable delivery every week, always on time.' }
    ]
  },
  {
    user: {
      username: 'rasafusion', email: 'rasafusion@demo.caterflow.local', fullName: 'Amir Hakim', phone: '014-6655443',
      businessName: 'Rasa Fusion Kitchen',
      address: '9, Jalan Dato Sulaiman, Taman Century, Johor Bahru, Johor',
      aboutUs: 'Modern fusion menus that mix Malaysian flavours with Western techniques. Plated weddings, birthday parties and private dinners.',
      logo: photo(P.salmonFine, 300), banner: photo(P.fineDining, 1400),
      gallery: [photo(P.fineDining), photo(P.salmonFine), photo(P.salmon), photo(P.cake), photo(P.pancakes)],
      operatingDays: ALL_DAYS, operatingHours: weekdayHours('11:00', '23:00', ALL_DAYS)
    },
    packages: [
      { name: 'Fusion Wedding Experience', description: 'Plated four-course dinner for 200 guests, with venue styling, waiters and a dessert table.', price: 9800, minPax: 200, maxPax: 350, category: 'deluxe', image: photo(P.fineDining), isLumpSumPackage: true, discountedPrice: 45, waitersAvailable: true, waiterQuantity: 10, waiterFee: 90, venueAvailable: true, venueFee: 2500, venues: [{ name: 'Glasshouse Garden', location: 'Johor Bahru', image: photo(P.fineDining, 600) }, { name: 'Riverside Hall', location: 'Iskandar Puteri', image: photo(P.salmonFine, 600) }] },
      { name: 'Birthday Party Set', description: 'Sharing platters, mains and a celebration cake for parties of 20 to 150.', price: 35, minPax: 20, maxPax: 150, category: 'standard', image: photo(P.cake) }
    ],
    foods: [
      { name: 'Truffle Fried Rice', category: 'rice' },
      { name: 'Salmon Teriyaki', category: 'main', image: photo(P.salmon, 400) },
      { name: 'Rendang Lamb Shank', category: 'main' },
      { name: 'Pan-seared Barramundi', category: 'main', image: photo(P.salmonFine, 400) },
      { name: 'Caesar Salad', category: 'side' },
      { name: 'Sambal Fries', category: 'side' },
      { name: 'Calamansi Mocktail', category: 'drink' },
      { name: 'Red Velvet Cake', category: 'dessert', image: photo(P.cake, 400) },
      { name: 'Pandan Pancake Stack', category: 'dessert', image: photo(P.pancakes, 400) }
    ],
    reviews: [
      { rating: 5, comment: 'The lamb shank rendang was unbelievable. Felt like a hotel wedding at half the price.' },
      { rating: 5, comment: 'Beautiful plating and the venue styling at Glasshouse Garden was stunning.' },
      { rating: 4, comment: 'Great birthday party food. Cake could be less sweet.' },
      { rating: 4, comment: 'Creative menu, guests kept taking photos of the food. A bit pricey but worth it.' },
      { rating: 5, comment: 'Amir and team handled our last-minute guest increase without any issue.' },
      { rating: 3, comment: 'Food was good but one main course came out lukewarm.' }
    ]
  }
];
