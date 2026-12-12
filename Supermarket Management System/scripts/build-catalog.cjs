/**
 * Al-Madina Supermarket & Cash & Carry
 * Real Photographic Offline Product Catalog & Asset Builder
 *
 * - 565 authentic Pakistani & international supermarket products across 10 exact categories
 * - Downloads authentic real product photographs from OpenFoodFacts, OpenBeautyFacts,
 *   OpenProductsFacts, Wikimedia Commons, Wikipedia, and verified Unsplash photography
 * - Converts & normalizes every image locally to compressed WebP via Sharp
 * - Generates 10 category thumbnail photographs (/public/assets/categories/*.webp)
 * - Generates /js/products-data.js with zero external URLs
 */

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const USER_AGENT = 'AlMadinaMartPOS/2.0 (https://almadinamart.local; supermarket-catalog-builder)';

const CATEGORIES_META = [
  {
    id: 'CAT-01',
    name: 'Grocery & Staples',
    folder: 'grocery',
    description: 'Atta, Basmati Rice, Daal, Sugar, Salt, Cooking Oil, Ghee, Pasta & Masalas',
    icon: '🌾',
    queries: ['basmati rice bag', 'cooking oil bottle', 'spices food grocery'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-02',
    name: 'Beverages & Drinks',
    folder: 'beverages',
    description: 'Soft Drinks, Mineral Water, Fruit Juices, Energy Drinks, Tea & Iced Tea',
    icon: '🥤',
    queries: ['coca cola pepsi beverage', 'fruit juice carton', 'soft drink bottles'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-03',
    name: 'Snacks, Chips & Biscuits',
    folder: 'snacks',
    description: 'Potato Chips, Kurkure, Pringles, Oreo, Tea Biscuits, Wafers, Nimko & Popcorn',
    icon: '🍪',
    queries: ['lays chips biscuits', 'potato chips bag', 'sandwich cookies pack'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-04',
    name: 'Dairy & Bakery',
    folder: 'dairy',
    description: 'UHT Milk, Yogurt, Butter, Cheese, Cream, Bread, Burger Buns, Rusks & Cakes',
    icon: '🥛',
    queries: ['milk carton dairy butter', 'cheese bread bakery', 'fresh milk bottle'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-05',
    name: 'Personal Care & Beauty',
    folder: 'personal-care',
    description: 'Beauty & Antiseptic Soaps, Shampoos, Face Wash, Toothpaste, Lotions & Deodorants',
    icon: '🧴',
    queries: ['shampoo soap skincare', 'toothpaste bottle personal care'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-06',
    name: 'Household Cleaning & Supplies',
    folder: 'household',
    description: 'Detergents, Dishwash, Toilet & Floor Cleaners, Tissue Paper, Sponges & Trash Bags',
    icon: '🧼',
    queries: ['laundry detergent cleaner', 'cleaning supplies spray bottle'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1585421514738-01798e348b17?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-07',
    name: 'Frozen & Ready-to-Cook Foods',
    folder: 'frozen-food',
    description: 'Chicken Nuggets, Fries, Parathas, Kebabs, Frozen Pizza, Vegetables & Ice Cream',
    icon: '❄️',
    queries: ['frozen pizza nuggets ice cream', 'ice cream tub cone'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-08',
    name: 'Confectionery & Chocolates',
    folder: 'chocolates',
    description: 'Dairy Milk, KitKat, Snickers, Galaxy, Toblerone, Kinder, Candy, Gum & Toffees',
    icon: '🍫',
    queries: ['chocolate bars candy pack', 'milk chocolate bar'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1511381939415-e44015466834?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-09',
    name: 'Baby Care & Kids Products',
    folder: 'baby-care',
    description: 'Pampers, Huggies, Baby Wipes, Lotions, Shampoos, Baby Food & Feeding Bottles',
    icon: '🍼',
    queries: ['baby diapers cerelac', 'baby bottle lotion'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=600&q=85',
  },
  {
    id: 'CAT-10',
    name: 'Kitchen, Home & Daily Essentials',
    folder: 'kitchen-home',
    description: 'Disposable Cups & Plates, Foil, Cling Film, Batteries, LED Bulbs & Stationery',
    icon: '🏠',
    queries: ['batteries foil paper cups', 'notebooks pens stationery'],
    fallbackUnsplash: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=600&q=85',
  },
];

const CATEGORY_FOLDERS = Object.fromEntries(CATEGORIES_META.map((c) => [c.name, c.folder]));

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

// Curated Unsplash real photographic fallback pool (ONLY downloaded locally at build time; zero external URLs in runtime)
const UNSPLASH_FALLBACKS = {
  rice: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=500&q=80',
  oil: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=500&q=80',
  ghee: 'https://images.unsplash.com/photo-1631451095765-2c91616fc9e6?auto=format&fit=crop&w=500&q=80',
  flour: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=80',
  sugar: 'https://images.unsplash.com/photo-1622484212850-eb596d769edc?auto=format&fit=crop&w=500&q=80',
  daal: 'https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=500&q=80',
  salt: 'https://images.unsplash.com/photo-1607672632458-9eb56696346b?auto=format&fit=crop&w=500&q=80',
  pasta: 'https://images.unsplash.com/photo-1621996346565-e3d5d6281781?auto=format&fit=crop&w=500&q=80',
  spices: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=500&q=80',
  ketchup: 'https://images.unsplash.com/photo-1589733955941-5eeaf752f6dd?auto=format&fit=crop&w=500&q=80',
  jam: 'https://images.unsplash.com/photo-1589135233689-d5860d5c8088?auto=format&fit=crop&w=500&q=80',
  honey: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=500&q=80',
  pickle: 'https://images.unsplash.com/photo-1594998893017-36147cbcae05?auto=format&fit=crop&w=500&q=80',
  soda: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=500&q=80',
  water: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=500&q=80',
  juice: 'https://images.unsplash.com/photo-1546173159-ac8b22a69460?auto=format&fit=crop&w=500&q=80',
  tea: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=500&q=80',
  coffee: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=500&q=80',
  chips: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=500&q=80',
  biscuit: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=500&q=80',
  popcorn: 'https://images.unsplash.com/photo-1578849278619-e73505e9610f?auto=format&fit=crop&w=500&q=80',
  milk: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=500&q=80',
  yogurt: 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=500&q=80',
  butter: 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&w=500&q=80',
  cheese: 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?auto=format&fit=crop&w=500&q=80',
  bread: 'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?auto=format&fit=crop&w=500&q=80',
  cake: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=500&q=80',
  eggs: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=500&q=80',
  soap: 'https://images.unsplash.com/photo-1600857544200-b2f666a9a2ec?auto=format&fit=crop&w=500&q=80',
  shampoo: 'https://images.unsplash.com/photo-1535585209827-a15fcdbc4c2d?auto=format&fit=crop&w=500&q=80',
  toothpaste: 'https://images.unsplash.com/photo-1559599101-f09722fb4948?auto=format&fit=crop&w=500&q=80',
  lotion: 'https://images.unsplash.com/photo-1608248597359-4976722881bb?auto=format&fit=crop&w=500&q=80',
  detergent: 'https://images.unsplash.com/photo-1585421514738-01798e348b17?auto=format&fit=crop&w=500&q=80',
  cleaner: 'https://images.unsplash.com/photo-1563453392212-326f5e854473?auto=format&fit=crop&w=500&q=80',
  tissue: 'https://images.unsplash.com/photo-1584556812952-905ffd02b115?auto=format&fit=crop&w=500&q=80',
  nuggets: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=500&q=80',
  fries: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=500&q=80',
  pizza: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=500&q=80',
  icecream: 'https://images.unsplash.com/photo-1501443762994-82bd5dace89a?auto=format&fit=crop&w=500&q=80',
  chicken: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=500&q=80',
  fish: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=500&q=80',
  chocolate: 'https://images.unsplash.com/photo-1511381939415-e44015466834?auto=format&fit=crop&w=500&q=80',
  candy: 'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?auto=format&fit=crop&w=500&q=80',
  baby: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=500&q=80',
  stationery: 'https://images.unsplash.com/photo-1456735190827-d1262f71b8a3?auto=format&fit=crop&w=500&q=80',
  kitchen: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=500&q=80',
  batteries: 'https://images.unsplash.com/photo-1619641805634-98e5c4df3c1e?auto=format&fit=crop&w=500&q=80',
  default: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=500&q=80',
};

// [category, subcategory, name, brand, unit, purchasePrice, sellingPrice, qty, searchGroup, expiryDate, description]
const RAW_PRODUCTS = [
  // 1. GROCERY & STAPLES (61 items)
  ['Grocery & Staples', 'Basmati Rice', 'Guard Supreme Extra Long Basmati Rice 5kg', 'Guard', '5kg Bag', 2150, 2550, 48, 'rice', '2027-12-15', 'Aged Pakistani aromatic extra-long kernel basmati grain.'],
  ['Grocery & Staples', 'Basmati Rice', 'Guard Ultimate Super Basmati Rice 1kg', 'Guard', '1kg Pouch', 450, 535, 65, 'rice', '2027-11-30', 'Aromatic pearl grain aged white basmati rice pack.'],
  ['Grocery & Staples', 'Basmati Rice', 'Falak Super Kernel Basmati Rice 5kg', 'Falak', '5kg Bag', 1980, 2350, 42, 'rice', '2027-12-20', 'Traditional aged non-sticky long grain basmati rice.'],
  ['Grocery & Staples', 'Cooking Oil', 'Dalda Fortified Cooking Oil 5L Tin', 'Dalda', '5L Tin', 2480, 2850, 56, 'oil', '2027-09-15', 'Fortified with Vitamin A & D using VTF trans-fat free process.'],
  ['Grocery & Staples', 'Basmati Rice', 'Falak Extreme Sella Basmati Rice 5kg', 'Falak', '5kg Bag', 2200, 2590, 36, 'rice', '2027-12-15', 'Extra long golden parboiled grain ideal for biryani.'],
  ['Grocery & Staples', 'Basmati Rice', 'Mughal Kainat 1121 Steam Basmati Rice 5kg', 'Mughal', '5kg Bag', 2260, 2670, 38, 'rice', '2027-11-25', 'High elongation fragrant 1121 Kainat rice for pulao and biryani.'],
  ['Grocery & Staples', 'Rice Varieties', 'Mughal Super Basmati Totay Broken Rice 5kg', 'Mughal', '5kg Bag', 1350, 1590, 52, 'rice', '2027-10-30', 'Economical aromatic broken rice for daily khichdi and kheer.'],
  ['Grocery & Staples', 'Rice Varieties', 'Falak Brown Basmati Diet Rice 1kg', 'Falak', '1kg Box', 495, 585, 34, 'rice', '2027-10-15', 'High fiber whole grain unpolished brown basmati rice.'],
  ['Grocery & Staples', 'Rice Varieties', 'Guard Jasmine Fragrant Thai Style Rice 2kg', 'Guard', '2kg Pouch', 880, 1040, 28, 'rice', '2027-11-10', 'Soft sticky aromatic rice suited for Asian stir-fries.'],
  ['Grocery & Staples', 'Wheat Flour (Atta)', 'Sunridge Chakki Fresh Whole Wheat Atta 10kg', 'Sunridge', '10kg Bag', 1240, 1450, 62, 'flour', '2027-05-15', 'Stone-ground whole wheat flour retaining natural dietary fiber.'],
  ['Grocery & Staples', 'Flour & Maida', 'Bake Parlor Super Fine Maida 1kg', 'Bake Parlor', '1kg Pack', 140, 175, 55, 'flour', '2027-08-20', 'Triple sifted pure white baking flour for naans and cakes.'],
  ['Grocery & Staples', 'Wheat Flour (Atta)', 'Sunridge Fortified Chakki Atta 5kg', 'Sunridge', '5kg Bag', 640, 750, 58, 'flour', '2027-05-25', 'Enriched with iron, folic acid, and zinc for family rotis.'],
  ['Grocery & Staples', 'Wheat Flour (Atta)', 'Fauji Fortified Whole Wheat Atta 10kg', 'Fauji', '10kg Bag', 1260, 1480, 50, 'flour', '2027-05-20', 'High fiber wheat atta milled cleanly for soft chapatis.'],
  ['Grocery & Staples', 'Wheat Flour (Atta)', 'Ashrafi Gold Chakki Atta 10kg', 'Ashrafi', '10kg Bag', 1220, 1420, 44, 'flour', '2027-05-10', 'Desi stone-milled whole grain wheat flour.'],
  ['Grocery & Staples', 'Gram Flour (Besan)', 'Ashrafi Pure Chana Besan Gram Flour 1kg', 'Ashrafi', '1kg Pouch', 290, 350, 48, 'flour', '2027-07-15', '100% pure milled chickpea besan for pakoras and kadhi.'],
  ['Grocery & Staples', 'Gram Flour (Besan)', 'National Pure Gram Flour Besan 1kg', 'National', '1kg Pouch', 310, 375, 45, 'flour', '2027-08-01', 'Clean aromatic fine gram flour free from impurities.'],
  ['Grocery & Staples', 'Corn Flour & Suji', 'Rafhan Pure Corn Flour 300g Box', 'Rafhan', '300g Box', 175, 220, 72, 'flour', '2028-02-15', 'Silky white thickening cornstarch for soups, gravies and custard.'],
  ['Grocery & Staples', 'Corn Flour & Suji', 'National Pure Corn Flour 250g Box', 'National', '250g Box', 145, 185, 64, 'flour', '2028-01-20', 'Crisp coating and gravy thickening corn flour.'],
  ['Grocery & Staples', 'Corn Flour & Suji', 'Sunridge Coarse Suji Semolina 1kg', 'Sunridge', '1kg Pack', 155, 190, 42, 'flour', '2027-07-30', 'Golden durum wheat semolina for traditional suji halwa.'],
  ['Grocery & Staples', 'Sugar', 'JDW Crystal White Refined Sugar 5kg', 'JDW Sugar', '5kg Bag', 710, 825, 68, 'sugar', '2028-06-01', 'Clean sulfur-free crystal white pure sugarcane sugar.'],
  ['Grocery & Staples', 'Sugar', 'JDW Fine White Sugar 1kg Poly Pack', 'JDW Sugar', '1kg Pack', 145, 170, 90, 'sugar', '2028-06-01', 'Daily household refined cane sugar crystals.'],
  ['Grocery & Staples', 'Sugar', 'Al-Madina Organic Desi Gurr Jaggery 1kg', 'Al-Madina', '1kg Block', 220, 280, 36, 'sugar', '2027-10-15', 'Unrefined golden farm sugarcane jaggery blocks.'],
  ['Grocery & Staples', 'Sugar', 'Al-Madina Crushed Desi Shakkar 1kg', 'Al-Madina', '1kg Pouch', 240, 295, 34, 'sugar', '2027-10-15', 'Natural unbleached sweet cane powder with mineral richness.'],
  ['Grocery & Staples', 'Salt', 'National Refined Iodized Table Salt 800g', 'National', '800g Pouch', 55, 70, 120, 'salt', '2028-12-31', 'Vacuum-evaporated pure free-flowing iodized table salt.'],
  ['Grocery & Staples', 'Salt', 'Himalayan Chef Pink Salt Shaker Jar 800g', 'Himalayan Chef', '800g Jar', 190, 245, 58, 'salt', '2029-01-01', '100% mineral-rich Khewra pink rock salt fine grain.'],
  ['Grocery & Staples', 'Salt', 'Himalayan Chef Coarse Pink Rock Salt 1kg', 'Himalayan Chef', '1kg Pouch', 140, 180, 46, 'salt', '2029-01-01', 'Natural coarse Khewra pink salt crystals for grinders.'],
  ['Grocery & Staples', 'Cooking Oil', 'Dalda Canola Oil Vitamin E 5L Bottle', 'Dalda', '5L Bottle', 2520, 2890, 44, 'oil', '2027-09-20', 'Low saturated fat heart-healthy canola oil bottle.'],
  ['Grocery & Staples', 'Cooking Oil', 'Dalda Fortified Cooking Oil 1L Pouch (Pack of 5)', 'Dalda', '5 x 1L Pouches', 2460, 2820, 38, 'oil', '2027-08-18', 'Convenient 1 litre refill pouches sealed for freshness.'],
  ['Grocery & Staples', 'Cooking Oil', 'Sufi Pure Sunflower Cooking Oil 5L Bottle', 'Sufi', '5L Bottle', 2440, 2790, 40, 'oil', '2027-09-10', 'Naturally rich in Vitamin E light golden sunflower oil.'],
  ['Grocery & Staples', 'Cooking Oil', 'Habib Pure Cooking Oil 5L Bottle', 'Habib', '5L Bottle', 2460, 2820, 42, 'oil', '2027-09-10', '100% pure cholesterol-free refined vegetable cooking oil.'],
  ['Grocery & Staples', 'Cooking Oil', 'Mezan Canola Cooking Oil 1L Pouch', 'Mezan', '1L Pouch', 495, 575, 65, 'oil', '2027-08-25', 'Heart-friendly zero cholesterol canola oil refill.'],
  ['Grocery & Staples', 'Cooking Oil', 'Eva Pure Cooking Oil 3L Bottle', 'Eva', '3L Bottle', 1490, 1720, 40, 'oil', '2027-09-01', 'Low oil absorption light healthy frying oil.'],
  ['Grocery & Staples', 'Ghee', 'Sufi Banaspati Ghee with VTF 5kg Tin', 'Sufi', '5kg Tin', 2450, 2820, 46, 'ghee', '2027-10-01', 'Traditional rich aroma banaspati cooking ghee tin.'],
  ['Grocery & Staples', 'Ghee', 'Dalda Banaspati Ghee 1kg Pouch', 'Dalda', '1kg Pouch', 495, 580, 70, 'ghee', '2027-10-15', 'Classic granular textured banaspati ghee for parathas.'],
  ['Grocery & Staples', 'Ghee', 'Habib Banaspati Ghee 1kg Pouch', 'Habib', '1kg Pouch', 490, 570, 62, 'ghee', '2027-10-10', 'Rich aromatic ghee for curries and traditional mithai.'],
  ['Grocery & Staples', 'Ghee', 'Nurpur Pure Desi Buffalo Butter Ghee 1kg Tin', 'Nurpur', '1kg Tin', 2100, 2490, 26, 'ghee', '2027-08-30', 'Pure clarified golden butterfat churned from buffalo cream.'],
  ['Grocery & Staples', 'Daal & Lentils', 'National Daal Chana Split Chickpeas 1kg', 'National', '1kg Pouch', 310, 370, 55, 'daal', '2027-11-20', 'Triple cleaned sortex grade yellow split chickpeas.'],
  ['Grocery & Staples', 'Daal & Lentils', 'Metro Selection Daal Masoor Red Split 1kg', 'Metro', '1kg Pouch', 270, 330, 60, 'daal', '2027-11-20', 'Quick-cooking split red masoor lentils free of stones.'],
  ['Grocery & Staples', 'Daal & Lentils', 'Metro Selection Daal Moong Dhuli Yellow 1kg', 'Metro', '1kg Pouch', 280, 340, 54, 'daal', '2027-11-20', 'Protein-rich washed yellow split moong lentils.'],
  ['Grocery & Staples', 'Daal & Lentils', 'Metro Selection Daal Mash Dhuli White 1kg', 'Metro', '1kg Pouch', 390, 480, 42, 'daal', '2027-11-20', 'Premium white washed urad mash lentils for fry daal.'],
  ['Grocery & Staples', 'Daal & Lentils', 'National Daal Moong Green Chilka 1kg', 'National', '1kg Pouch', 265, 325, 38, 'daal', '2027-11-15', 'High fiber split green moong beans with husk.'],
  ['Grocery & Staples', 'Daal & Lentils', 'National Daal Mash Black Chilka 1kg', 'National', '1kg Pouch', 375, 455, 35, 'daal', '2027-11-15', 'Nutritious split black urad lentils with outer skin.'],
  ['Grocery & Staples', 'Pulses & Beans', 'National Safaid Chana Kabuli Jumbo 1kg', 'National', '1kg Pouch', 340, 420, 48, 'daal', '2027-12-01', 'Jumbo sortex cleaned white chickpeas for chana chaat.'],
  ['Grocery & Staples', 'Pulses & Beans', 'National Kala Chana Desi Brown 1kg', 'National', '1kg Pouch', 250, 310, 44, 'daal', '2027-12-01', 'Rich iron-dense small brown desi chickpeas.'],
  ['Grocery & Staples', 'Pulses & Beans', 'National Red Lobia Kidney Beans 1kg', 'National', '1kg Pouch', 330, 410, 40, 'daal', '2027-12-01', 'Plump red rajma kidney beans for hearty curries.'],
  ['Grocery & Staples', 'Pasta & Noodles', 'Bake Parlor Fancy Spaghetti Pasta 500g', 'Bake Parlor', '500g Pack', 195, 240, 62, 'pasta', '2028-03-01', 'Made from premium durum wheat semolina with spice sachet.'],
  ['Grocery & Staples', 'Pasta & Noodles', 'Kolson Elbow Macaroni Pasta 400g', 'Kolson', '400g Pack', 175, 220, 68, 'pasta', '2028-03-10', 'Quick-boiling durum wheat elbow macaroni tubes.'],
  ['Grocery & Staples', 'Pasta & Noodles', 'Bake Parlor Fusilli Spiral Macaroni 400g', 'Bake Parlor', '400g Pack', 180, 225, 54, 'pasta', '2028-03-15', 'Twisted spiral macaroni ideal for chicken pasta bakes.'],
  ['Grocery & Staples', 'Pasta & Noodles', 'Kolson Penne Rigate Pasta 400g', 'Kolson', '400g Pack', 185, 230, 50, 'pasta', '2028-03-20', 'Ribbed tubular Italian-style pasta made in Pakistan.'],
  ['Grocery & Staples', 'Vermicelli', 'Bake Parlor Roasted Thin Vermicelli 150g', 'Bake Parlor', '150g Pack', 75, 95, 92, 'pasta', '2028-01-15', 'Fine roasted wheat seviyan for sheer khurma and desserts.'],
  ['Grocery & Staples', 'Vermicelli', 'Kolson Thin Seviyan Vermicelli 150g', 'Kolson', '150g Pack', 75, 95, 84, 'pasta', '2028-01-15', 'Traditional golden delicate wheat vermicelli strands.'],
  ['Grocery & Staples', 'Spices & Essentials', 'Shan Bombay Biryani Recipe Masala 50g', 'Shan', '50g Box', 115, 140, 95, 'spices', '2028-04-01', 'Authentic balanced Pakistani spice blend for Bombay biryani.'],
  ['Grocery & Staples', 'Spices & Essentials', 'National Chicken Karahi Masala 50g', 'National', '50g Box', 110, 135, 88, 'spices', '2028-04-01', 'Classic Lahori tomato and green chili wok seasoning.'],
  ['Grocery & Staples', 'Spices & Essentials', 'Mehran Red Chili Powder Lal Mirch 200g', 'Mehran', '200g Box', 235, 290, 56, 'spices', '2028-02-28', 'Finely ground pure bright red chili spice powder.'],
  ['Grocery & Staples', 'Spices & Essentials', 'National Tomato Ketchup Pouch 800g', 'National', '800g Pouch', 340, 420, 74, 'ketchup', '2027-09-30', 'Rich tangy tomato ketchup made from sun-ripened tomatoes.'],
  ['Grocery & Staples', 'Pasta & Noodles', 'Knorr Chatt Patta Instant Noodles (4-Pack)', 'Knorr', '4 x 66g Pack', 220, 270, 92, 'pasta', '2028-03-01', 'Tangy spicy instant wheat noodles ready in 2 minutes.'],
  ['Grocery & Staples', 'Pasta & Noodles', 'Knorr Chicken Instant Noodles Family Pack (6 Pcs)', 'Knorr', '6 x 66g Pack', 320, 390, 84, 'pasta', '2028-03-01', 'Kids favorite savory chicken broth instant noodles.'],
  ['Grocery & Staples', 'Sauces & Condiments', 'National Classic Real Mayonnaise Spout Pouch 500g', 'National', '500g Pouch', 360, 445, 58, 'ketchup', '2027-10-15', 'Rich creamy egg mayonnaise for sandwiches and salads.'],
  ['Grocery & Staples', 'Pickles & Achar', 'National Mixed Fruit & Mango Achar Pickle 400g', 'National', '400g Glass Jar', 320, 395, 52, 'pickle', '2028-02-20', 'Traditional spicy mustard oil Pakistani mango and lemon pickle.'],
  ['Grocery & Staples', 'Jams & Spreads', "Mitchell's Mixed Fruit Preserve Jam 440g Jar", "Mitchell's", '440g Glass Jar', 380, 470, 56, 'jam', '2028-05-01', 'Thick fruity breakfast jam cooked from real orchard fruits.'],
  ['Grocery & Staples', 'Honey', 'Marhaba Pure Acacia & Sidr Honey Jar 500g', 'Marhaba', '500g Glass Jar', 820, 995, 40, 'honey', '2029-01-01', '100% pure natural unfiltered floral bee honey.'],

  // 2. BEVERAGES & DRINKS (57 items)
  ['Beverages & Drinks', 'Soft Drinks', 'Coca-Cola Classic PET Bottle 500ml', 'Coca-Cola', '500ml Bottle', 95, 120, 120, 'soda', '2027-06-30', 'Classic chilled sparkling cola soft drink 500ml bottle.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Coca-Cola Family Party Bottle 1.5L', 'Coca-Cola', '1.5L Bottle', 165, 200, 95, 'soda', '2027-06-30', 'Family dining table 1.5L carbonated cola bottle.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Coca-Cola Regular Aluminum Can 250ml', 'Coca-Cola', '250ml Can', 82, 100, 110, 'soda', '2027-09-30', 'Crisp chilled 250ml aluminum can of classic Coca-Cola.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Coca-Cola Zero Sugar Bottle 500ml', 'Coca-Cola', '500ml Bottle', 95, 120, 65, 'soda', '2027-06-30', 'Zero sugar zero calorie refreshing cola refreshment.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Coca-Cola Jumbo Celebration Bottle 2.25L', 'Coca-Cola', '2.25L Bottle', 215, 260, 54, 'soda', '2027-06-30', 'Mega gathering bottle for dinners and events.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Pepsi Cola Classic Bottle 500ml', 'Pepsi', '500ml Bottle', 95, 120, 115, 'soda', '2027-06-30', 'Bold refreshing Pepsi cola carbonated 500ml bottle.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Pepsi Cola Party Bottle 1.5L', 'Pepsi', '1.5L Bottle', 165, 200, 90, 'soda', '2027-06-30', '1.5L family size crisp chilled Pepsi bottle.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Pepsi Regular Can 250ml', 'Pepsi', '250ml Can', 82, 100, 105, 'soda', '2027-09-30', 'Chilled 250ml metallic soda can.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Pepsi Black Zero Sugar Can 250ml', 'Pepsi', '250ml Can', 82, 100, 55, 'soda', '2027-09-30', 'Max taste with zero sugar in chilled sleek can.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Sprite Lemon Lime Bottle 500ml', 'Sprite', '500ml Bottle', 95, 120, 108, 'soda', '2027-06-30', 'Crisp caffeine-free lemon-lime carbonated soda.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Sprite Lemon Lime Family Bottle 1.5L', 'Sprite', '1.5L Bottle', 165, 200, 88, 'soda', '2027-06-30', 'Clean sparkling lemon-lime thirst quencher 1.5L.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Sprite Mint Flavor Can 250ml', 'Sprite', '250ml Can', 85, 105, 72, 'soda', '2027-09-30', 'Cool garden mint twisted lemon-lime soda can.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Fanta Orange Carbonated Bottle 500ml', 'Fanta', '500ml Bottle', 95, 120, 92, 'soda', '2027-06-30', 'Bright bubbly fruity orange flavored soft drink.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Fanta Orange Family Bottle 1.5L', 'Fanta', '1.5L Bottle', 165, 200, 74, 'soda', '2027-06-30', 'Sparkling citrus orange soft drink for gatherings.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Fanta Apple Green Bottle 500ml', 'Fanta', '500ml Bottle', 95, 120, 60, 'soda', '2027-06-30', 'Sweet crisp green apple carbonated soda.'],
  ['Beverages & Drinks', 'Soft Drinks', '7UP Refreshing Lemon Lime Bottle 500ml', '7UP', '500ml Bottle', 95, 120, 100, 'soda', '2027-06-30', '100% natural lemon-lime flavored bubbly soda.'],
  ['Beverages & Drinks', 'Soft Drinks', '7UP Lemon Lime Party Bottle 1.5L', '7UP', '1.5L Bottle', 165, 200, 84, 'soda', '2027-06-30', 'Clear digestive friendly lemon-lime soda bottle.'],
  ['Beverages & Drinks', 'Soft Drinks', '7UP Zero Sugar Sleek Can 250ml', '7UP', '250ml Can', 82, 100, 62, 'soda', '2027-09-30', 'Crisp lime refreshment with zero calories.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Mountain Dew Citrus Blast Bottle 500ml', 'Mountain Dew', '500ml Bottle', 95, 120, 95, 'soda', '2027-06-30', 'Bold energized citrus soda for thrill seekers.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Mountain Dew Party Bottle 1.5L', 'Mountain Dew', '1.5L Bottle', 165, 200, 70, 'soda', '2027-06-30', 'Large citrus carbonated beverage 1.5L.'],
  ['Beverages & Drinks', 'Soft Drinks', 'Pakola Ice Cream Soda Can 250ml', 'Pakola', '250ml Can', 80, 100, 112, 'soda', '2027-09-15', 'Iconic Pakistani green ice cream soda refreshment.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Sting Berry Blast Energy Bottle 500ml', 'Sting', '500ml Bottle', 105, 130, 96, 'soda', '2027-08-20', 'Electrifying strawberry flavor energy drink with B-vitamins.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Sting Berry Blast Energy Can 250ml', 'Sting', '250ml Can', 90, 115, 104, 'soda', '2027-09-20', 'Instant energy boost with crisp red berry fizz.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Sting Gold Rush Energy Can 250ml', 'Sting', '250ml Can', 90, 115, 78, 'soda', '2027-09-20', 'Crisp golden ginseng citrus energy drink.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Red Bull Classic Energy Drink Can 250ml', 'Red Bull', '250ml Can', 295, 360, 72, 'soda', '2028-01-15', 'Vitalizes body and mind with caffeine, taurine and B-vitamins.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Red Bull Sugarfree Energy Can 250ml', 'Red Bull', '250ml Can', 295, 360, 48, 'soda', '2028-01-15', 'Original Red Bull wings without sugar.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Monster Energy Original Green Can 355ml', 'Monster', '355ml Can', 330, 410, 40, 'soda', '2028-02-01', 'Smooth taurine energy blend in 355ml chilled can.'],
  ['Beverages & Drinks', 'Energy Drinks', 'Lucozade Sport Orange Energy Drink 500ml', 'Lucozade', '500ml Bottle', 195, 245, 38, 'soda', '2027-10-15', 'Isotonic glucose electrolyte hydration drink.'],
  ['Beverages & Drinks', 'Mineral Water', 'Nestle Pure Life Drinking Water 500ml', 'Nestle', '500ml Bottle', 48, 65, 140, 'water', '2028-12-31', 'Pure protected source mineral water pocket bottle.'],
  ['Beverages & Drinks', 'Mineral Water', 'Nestle Pure Life Mineral Water 1.5L', 'Nestle', '1.5L Bottle', 85, 110, 120, 'water', '2028-12-31', 'Balanced mineral hydration 1.5L dining table bottle.'],
  ['Beverages & Drinks', 'Mineral Water', 'Nestle Pure Life Family Dispenser 5L', 'Nestle', '5L Bottle', 225, 275, 48, 'water', '2028-12-31', 'Large 5L sealed mineral drinking water bottle.'],
  ['Beverages & Drinks', 'Mineral Water', 'Aquafina Purified Drinking Water 500ml', 'Aquafina', '500ml Bottle', 45, 60, 125, 'water', '2028-12-31', 'Seven-step hydro-purified crisp drinking water.'],
  ['Beverages & Drinks', 'Mineral Water', 'Aquafina Drinking Water Bottle 1.5L', 'Aquafina', '1.5L Bottle', 80, 105, 110, 'water', '2028-12-31', 'Clean pure drinking water in 1.5L PET bottle.'],
  ['Beverages & Drinks', 'Mineral Water', 'Dasani Sparkling & Pure Water 600ml', 'Dasani', '600ml Bottle', 52, 70, 90, 'water', '2028-12-31', 'Crisp purified water enhanced with minerals for fresh taste.'],
  ['Beverages & Drinks', 'Mango Juice', 'Nestle Fruita Vitals Chaunsa Mango 1L', 'Nestle', '1L Tetra Pak', 295, 360, 74, 'juice', '2027-07-15', 'Thick velvety nectar squeezed from Punjab Chaunsa mangoes.'],
  ['Beverages & Drinks', 'Mango Juice', 'Shezan All Natural Mango Juice 1L', 'Shezan', '1L Tetra Pak', 235, 290, 68, 'juice', '2027-07-20', 'Pure ripe mango fruit drink with zero artificial color.'],
  ['Beverages & Drinks', 'Mango Juice', 'Maza Mango Fruit Drink 250ml', 'Maza', '250ml Tetra Pak', 65, 85, 86, 'juice', '2027-06-30', 'Lunchbox size refreshing mango nectar pack.'],
  ['Beverages & Drinks', 'Apple Juice', 'Nestle Fruita Vitals Red Apple Nectar 1L', 'Nestle', '1L Tetra Pak', 295, 360, 64, 'juice', '2027-07-15', 'Crisp sweet juice crafted from mountain red apples.'],
  ['Beverages & Drinks', 'Apple Juice', 'Shezan Swat Apple Juice 1L Tetra Pak', 'Shezan', '1L Tetra Pak', 235, 290, 58, 'juice', '2027-07-20', 'Natural cloudy apple juice made from Swat valley fruit.'],
  ['Beverages & Drinks', 'Apple Juice', 'Tops Refreshing Apple Nectar 250ml', 'Tops', '250ml Tetra Pak', 65, 85, 76, 'juice', '2027-06-30', 'Refreshing apple drink carton with bendy straw.'],
  ['Beverages & Drinks', 'Orange Juice', 'Nestle Fruita Vitals Kinnow Orange 1L', 'Nestle', '1L Tetra Pak', 295, 360, 60, 'juice', '2027-07-15', 'Rich Vitamin C citrus nectar pressed from Sargodha kinnow.'],
  ['Beverages & Drinks', 'Orange Juice', 'Rani Float Orange Pulp Can 240ml', 'Rani', '240ml Can', 145, 180, 66, 'juice', '2027-10-10', 'Delicious orange fruit drink bursting with real orange pulp.'],
  ['Beverages & Drinks', 'Fruit Juices', 'Shezan Pink Guava Nectar 1L', 'Shezan', '1L Tetra Pak', 235, 290, 52, 'juice', '2027-07-20', 'Aromatic pink guava nectar carton.'],
  ['Beverages & Drinks', 'Fruit Juices', 'Nestle Fruita Vitals Red Grapes Juice 1L', 'Nestle', '1L Tetra Pak', 305, 370, 48, 'juice', '2027-07-15', 'Antioxidant rich crimson red grape fruit nectar.'],
  ['Beverages & Drinks', 'Fruit Juices', 'Tang Instant Orange Drink Powder 500g', 'Tang', '500g Pouch', 380, 460, 62, 'juice', '2028-04-01', 'Fortified Vitamin C instant refreshing orange drink mix.'],
  ['Beverages & Drinks', 'Flavoured Milk', 'Dayfresh Chocolate Flavored Milk 235ml', 'Dayfresh', '235ml Bottle', 95, 120, 74, 'milk', '2027-04-20', 'Smooth cocoa flavored fresh cow milk drink.'],
  ['Beverages & Drinks', 'Flavoured Milk', 'Dayfresh Strawberry Flavored Milk 235ml', 'Dayfresh', '235ml Bottle', 95, 120, 68, 'milk', '2027-04-20', 'Sweet berry pink flavored pure dairy drink.'],
  ['Beverages & Drinks', 'Flavoured Milk', 'Olpers Flavored Badam Zafran Milk 180ml', "Olper's", '180ml Tetra Pak', 75, 95, 80, 'milk', '2027-05-10', 'Rich roasted almond and saffron flavored dairy treat.'],
  ['Beverages & Drinks', 'Flavoured Milk', 'Nestle Milo Chocolate Malt Milk 180ml', 'Nestle', '180ml Tetra Pak', 82, 105, 86, 'milk', '2027-06-15', 'Nourishing cocoa malt milk with Active-Go vitamins.'],
  ['Beverages & Drinks', 'Iced Tea', 'Lipton Iced Tea Lemon 500ml Bottle', 'Lipton', '500ml Bottle', 145, 180, 56, 'tea', '2027-08-15', 'Chilled black tea extract infused with crisp lemon juice.'],
  ['Beverages & Drinks', 'Iced Tea', 'Lipton Iced Tea Peach 500ml Bottle', 'Lipton', '500ml Bottle', 145, 180, 52, 'tea', '2027-08-15', 'Smooth summer peach flavored ready-to-drink iced tea.'],
  ['Beverages & Drinks', 'Iced Tea', 'Nestea Lemon Iced Tea Instant Mix 400g', 'Nestea', '400g Jar', 340, 420, 38, 'tea', '2028-01-10', 'Instant soluble iced tea powder with tangy lemon zest.'],
  ['Beverages & Drinks', 'Herbal & Tea', 'Hamdard Rooh Afza Herbal Sharbat 800ml', 'Hamdard', '800ml Bottle', 395, 475, 88, 'juice', '2028-05-01', 'Iconic red herbal cooling drink syrup for milk and water.'],
  ['Beverages & Drinks', 'Herbal & Tea', 'Tapal Danedar Black Tea Family 900g', 'Tapal', '900g Pouch', 1520, 1790, 64, 'tea', '2028-02-01', 'Rich granular Pakistani chai leaf blend.'],
  ['Beverages & Drinks', 'Herbal & Tea', 'Nescafe Classic Instant Coffee Jar 100g', 'Nescafe', '100g Jar', 850, 1050, 42, 'coffee', '2028-06-01', '100% pure roasted coffee beans in aroma-lock glass jar.'],
  ['Beverages & Drinks', 'Herbal & Tea', 'Lipton Yellow Label Black Tea Bags (100 Pcs)', 'Lipton', '100 Tea Bags Box', 720, 880, 58, 'tea', '2028-03-15', 'Sun-ripened rich Assam & Kenyan blend enveloped tea bags.'],
  ['Beverages & Drinks', 'Herbal & Tea', 'Vital Black Granular Tea Family Pack 900g', 'Vital', '900g Pouch', 1420, 1690, 50, 'tea', '2028-02-15', 'Strong aromatic Pakistani morning chai loose leaf blend.'],

  // 3. SNACKS, CHIPS & BISCUITS (55 items)
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Lays Masala Potato Chips 50g', 'Lays', '50g Pack', 55, 70, 110, 'chips', '2027-04-30', 'Crispy thinly sliced potatoes dusted in spicy Pakistani masala.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Lays Classic Salted Chips 50g', 'Lays', '50g Pack', 55, 70, 105, 'chips', '2027-04-30', 'Lightly salted crisp golden farm potato chips.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Lays French Cheese Chips Family 90g', 'Lays', '90g Bag', 95, 120, 82, 'chips', '2027-04-30', 'Smooth creamy French cheese seasoned thin potato crisps.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Lays Yogurt & Herb Crisps 50g', 'Lays', '50g Pack', 55, 70, 88, 'chips', '2027-04-30', 'Cool tangy yogurt and garden herbs potato chips.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Lays Wavy Flaming Hot Ridge Cut 75g', 'Lays', '75g Bag', 85, 105, 76, 'chips', '2027-04-30', 'Thick crinkle cut potato crisps with fiery chili crunch.'],
  ['Snacks, Chips & Biscuits', 'Extruded Snacks', 'Kurkure Toofani Masala Twists 65g', 'Kurkure', '65g Bag', 55, 70, 96, 'chips', '2027-05-15', 'Crunchy corn twists bursting with tangy chatpata spice.'],
  ['Snacks, Chips & Biscuits', 'Extruded Snacks', 'Kurkure Red Chili Jhatka 65g', 'Kurkure', '65g Bag', 55, 70, 84, 'chips', '2027-05-15', 'Extra fiery red chili flavored crunchy puffs.'],
  ['Snacks, Chips & Biscuits', 'Extruded Snacks', 'Kurkure Chutney Chaska Twists 65g', 'Kurkure', '65g Bag', 55, 70, 78, 'chips', '2027-05-15', 'Tangy mint tamarind chutney coated corn crisps.'],
  ['Snacks, Chips & Biscuits', 'Stacked Chips', 'Pringles Original Salted Canister 165g', 'Pringles', '165g Can', 480, 590, 48, 'chips', '2027-11-20', 'Uniform crisp saddle-shaped potato chips in resealable tube.'],
  ['Snacks, Chips & Biscuits', 'Stacked Chips', 'Pringles Sour Cream & Onion 165g', 'Pringles', '165g Can', 495, 610, 46, 'chips', '2027-11-20', 'Creamy sour cream and chive seasoned stackable chips.'],
  ['Snacks, Chips & Biscuits', 'Stacked Chips', 'Pringles Hot & Spicy Canister 165g', 'Pringles', '165g Can', 495, 610, 42, 'chips', '2027-11-20', 'Bold pepper spiced potato crisps in signature canister.'],
  ['Snacks, Chips & Biscuits', 'Cheese Puffs', 'Cheetos Flaming Hot Crunchy 55g', 'Cheetos', '55g Bag', 55, 70, 92, 'chips', '2027-05-20', 'Crunchy baked corn curls coated in bold chili cheese.'],
  ['Snacks, Chips & Biscuits', 'Cheese Puffs', 'Cheetos Ocean Safari Cheese Puffs 50g', 'Cheetos', '50g Bag', 55, 70, 88, 'chips', '2027-05-20', 'Melt-in-mouth cheddar cheese snacks shaped for kids.'],
  ['Snacks, Chips & Biscuits', 'Cheese Puffs', 'Cheetos Bites BBQ Puff Ball 55g', 'Cheetos', '55g Bag', 55, 70, 74, 'chips', '2027-05-20', 'Smoky sweet barbecue puffed corn bites.'],
  ['Snacks, Chips & Biscuits', 'Tortilla Chips', 'Doritos Nacho Cheese Tortilla Chips 140g', 'Doritos', '140g Bag', 220, 275, 58, 'chips', '2027-06-15', 'Triangle stone-ground corn chips loaded with nacho cheese.'],
  ['Snacks, Chips & Biscuits', 'Tortilla Chips', 'Doritos Sweet Chili Pepper 140g', 'Doritos', '140g Bag', 220, 275, 54, 'chips', '2027-06-15', 'Sweet and spicy toasted corn tortilla triangles.'],
  ['Snacks, Chips & Biscuits', 'Tortilla Chips', 'Doritos Cool Ranch Tortilla Chips 140g', 'Doritos', '140g Bag', 220, 275, 44, 'chips', '2027-06-15', 'Tangy buttermilk ranch seasoned crunchy corn chips.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Super Crisp Bar-B-Q Potato Chips 60g', 'Super Crisp', '60g Bag', 55, 70, 86, 'chips', '2027-05-10', 'Crinkle cut smoky barbecue local potato crisps.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Super Crisp Classic Salted Crisps 60g', 'Super Crisp', '60g Bag', 55, 70, 80, 'chips', '2027-05-10', 'Light crispy salted potato slices for everyday snacking.'],
  ['Snacks, Chips & Biscuits', 'Potato Chips', 'Super Crisp Tangy Tomato Crisps 60g', 'Super Crisp', '60g Bag', 55, 70, 72, 'chips', '2027-05-10', 'Zesty sweet-sour tomato spiced ridge potato chips.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'Oreo Original Vanilla Creme Cookies 119g', 'Oreo', '119g Pack', 110, 140, 94, 'biscuit', '2027-10-15', 'Iconic cocoa wafers filled with rich sweet vanilla creme.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'Oreo Chocolate Creme Sandwich Pack 119g', 'Oreo', '119g Pack', 110, 140, 86, 'biscuit', '2027-10-15', 'Double chocolate creme sandwiched between dark cocoa biscuits.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'Oreo Golden Vanilla Cookies 119g', 'Oreo', '119g Pack', 110, 140, 68, 'biscuit', '2027-10-15', 'Crisp golden vanilla biscuits filled with creamy frosting.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'LU Prince Chocolate Biscuits Family Pack', 'LU', '180g Pack', 145, 175, 90, 'biscuit', '2027-09-20', 'Kids favorite rich cocoa creme sandwiched between crisp biscuits.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'LU Prince Chocolate Tiffin Box (6 Packs)', 'LU', '6 Mini Packs', 130, 160, 84, 'biscuit', '2027-09-20', 'Convenient school lunchbox chocolate sandwich packs.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'Peek Freans Sooper Egg & Milk Family Pack', 'Peek Freans', '196g Pack', 145, 175, 110, 'biscuit', '2027-10-10', 'Pakistan top selling sweet tea biscuit with real egg and milk.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'Peek Freans Sooper Classic Half Roll', 'Peek Freans', '112g Pack', 52, 65, 120, 'biscuit', '2027-10-10', 'Crispy golden egg and milk biscuit roll for chai time.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'Peek Freans Sooper Elaichi Cardamom Pack', 'Peek Freans', '112g Pack', 52, 65, 86, 'biscuit', '2027-10-10', 'Fragrant green cardamom infused soft melt biscuit.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'Peek Freans Gluco Wheat Energy Pack (6 Pcs)', 'Peek Freans', '6 Mini Packs', 120, 150, 74, 'biscuit', '2027-09-30', 'Wholesome nutritious wheat biscuits with glucose energy.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'Peek Freans Marie Light Tea Biscuits', 'Peek Freans', '180g Pack', 135, 165, 70, 'biscuit', '2027-09-30', 'Light low-fat round tea biscuits.'],
  ['Snacks, Chips & Biscuits', 'Crackers', 'LU TUC Salted Light Crackers Family Pack', 'LU', '150g Pack', 135, 165, 88, 'biscuit', '2027-10-05', 'Flaky melt-in-the-mouth oven baked salted crackers.'],
  ['Snacks, Chips & Biscuits', 'Crackers', 'LU TUC Paprika Chili Crackers Pack', 'LU', '150g Pack', 140, 170, 62, 'biscuit', '2027-10-05', 'Light crisp savory crackers topped with mild paprika spice.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'LU Gala Desi Butter Biscuits Family Pack', 'LU', '180g Pack', 135, 165, 82, 'biscuit', '2027-10-12', 'Rich buttery aromatic tea biscuits crafted with ghee essence.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'LU Candi Brown Sugar Biscuits Family Pack', 'LU', '180g Pack', 135, 165, 78, 'biscuit', '2027-10-12', 'Crunchy caramelized brown sugar and cinnamon tea biscuits.'],
  ['Snacks, Chips & Biscuits', 'Tea Biscuits', 'LU Wheatable Whole Grain Digestive Pack', 'LU', '190g Pack', 155, 190, 65, 'biscuit', '2027-10-15', 'High fiber wholesome brown wheat digestive cookies.'],
  ['Snacks, Chips & Biscuits', 'Chocolate Biscuits', 'Peek Freans Chocolatto Rich Choco Biscuits', 'Peek Freans', '150g Pack', 155, 190, 76, 'biscuit', '2027-09-15', 'Crunchy cocoa shell filled with molten chocolate cream center.'],
  ['Snacks, Chips & Biscuits', 'Chocolate Biscuits', 'Bisconni Cocomo Chocolate Party Pack', 'Bisconni', '160g Bag', 135, 165, 98, 'biscuit', '2027-08-25', 'Mini bite sized hollow shells filled with sweet milk chocolate.'],
  ['Snacks, Chips & Biscuits', 'Chocolate Biscuits', 'Bisconni Chocolate Chip Cookies Family Pack', 'Bisconni', '160g Pack', 145, 175, 74, 'biscuit', '2027-08-25', 'Crunchy butter cookies loaded with real dark chocolate chips.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'Peek Freans Rio Strawberry Cream Roll', 'Peek Freans', '112g Pack', 52, 65, 84, 'biscuit', '2027-09-25', 'Cocoa sandwich biscuits filled with sweet strawberry cream.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'Bisconni Rite Chocolate Vanilla Cookies', 'Bisconni', '150g Pack', 145, 180, 68, 'biscuit', '2027-09-25', 'Dark cocoa cookies sandwiching velvety white cream.'],
  ['Snacks, Chips & Biscuits', 'Cream Biscuits', 'Bisconni Jam Hearts Biscuits Box (6 Packs)', 'Bisconni', '6 Mini Packs', 135, 165, 64, 'biscuit', '2027-09-10', 'Golden butter biscuits topped with fruity strawberry jam center.'],
  ['Snacks, Chips & Biscuits', 'Wafers', 'Bisconni Novita Hazelnut Wafer Rolls Box', 'Bisconni', '12 Tubes Box', 195, 245, 58, 'biscuit', '2027-09-15', 'Crisp rolled wafers filled with creamy cocoa hazelnut center.'],
  ['Snacks, Chips & Biscuits', 'Wafers', 'Loacker Quadratini Chocolate Wafers 125g', 'Loacker', '125g Bag', 390, 480, 36, 'biscuit', '2027-12-10', 'Bite-sized Alpine crispy wafer cubes with chocolate cream layers.'],
  ['Snacks, Chips & Biscuits', 'Wafers', 'Hilal Choc-O-Wafer Bar Box of 12', 'Hilal', '12 Bars Box', 190, 240, 64, 'biscuit', '2027-08-30', 'Crispy multi-layered sugar wafer dipped in cocoa coating.'],
  ['Snacks, Chips & Biscuits', 'Nimko', 'Nimko Super Special Daal Moong & Mix 250g', 'Nimko Super', '250g Pouch', 160, 200, 74, 'chips', '2027-06-20', 'Crispy fried lentils, peanuts, sev and tangy chaat masala.'],
  ['Snacks, Chips & Biscuits', 'Nimko', 'Nimko Spicy Daal Moth Crunchy Mix 250g', 'Nimko Super', '250g Pouch', 160, 200, 66, 'chips', '2027-06-20', 'Spiced fried masoor lentils with crunchy sev and nuts.'],
  ['Snacks, Chips & Biscuits', 'Nimko', 'Nimko Salted Roasted Peanuts 250g', 'Nimko Super', '250g Pouch', 165, 210, 60, 'chips', '2027-07-05', 'Golden dry-roasted crunchy salted moong phali peanuts.'],
  ['Snacks, Chips & Biscuits', 'Nimko', 'United King Karachis Khatta Meetha Nimko 200g', 'United King', '200g Pouch', 150, 190, 52, 'chips', '2027-06-30', 'Sweet and tangy crunchy cornflakes, raisins and gram mixture.'],
  ['Snacks, Chips & Biscuits', 'Popcorn', 'ACT II Butter Lovers Microwave Popcorn 85g', 'ACT II', '85g Pack', 165, 210, 62, 'popcorn', '2027-11-15', 'Warm theatre-style golden butter popcorn ready in 3 minutes.'],
  ['Snacks, Chips & Biscuits', 'Popcorn', 'Popz Classic Caramel Ready Popcorn Bag 70g', 'Popz', '70g Bag', 95, 125, 58, 'popcorn', '2027-07-20', 'Crispy popped corn glazed in sweet golden caramel.'],
  ['Snacks, Chips & Biscuits', 'Salted Snacks', 'Kolson Slanty Jalapeno Corn Tubes 55g', 'Kolson', '55g Bag', 50, 65, 86, 'chips', '2027-05-15', 'Crunchy hollow snack tubes dusted in zesty green jalapeno.'],
  ['Snacks, Chips & Biscuits', 'Salted Snacks', 'Kolson Slanty Classic Salted 55g', 'Kolson', '55g Bag', 50, 65, 78, 'chips', '2027-05-15', 'Light salty puffed corn snacks for all ages.'],
  ['Snacks, Chips & Biscuits', 'Salted Snacks', 'Kurleez Mirch Masala Potato Crisps 60g', 'Kurleez', '60g Bag', 55, 70, 74, 'chips', '2027-05-10', 'Curved spicy red masala potato crisps.'],
  ['Snacks, Chips & Biscuits', 'Salted Snacks', 'Kolson Cheese Balls Crunchy Tub 60g', 'Kolson', '60g Bag', 55, 70, 70, 'chips', '2027-05-10', 'Baked crispy golden corn spheres coated in real cheddar.'],
  ['Snacks, Chips & Biscuits', 'Salted Snacks', 'Peek Freans Peanut Pik Cookies Family Pack', 'Peek Freans', '180g Pack', 145, 180, 66, 'biscuit', '2027-10-05', 'Sweet and salty golden biscuits topped with roasted peanuts.'],

  // 4. DAIRY & BAKERY (55 items)
  ['Dairy & Bakery', 'UHT Milk', "Olper's Full Cream Fresh Milk 1 Litre", "Olper's", '1L Tetra Pak', 285, 330, 96, 'milk', '2027-05-15', 'Pure wholesome UHT treated homogenized farm milk.'],
  ['Dairy & Bakery', 'UHT Milk', "Olper's Full Cream Milk Family Pack 1.5L", "Olper's", '1.5L Tetra Pak', 415, 480, 62, 'milk', '2027-05-15', 'Economy 1.5 litre family milk carton for daily tea and porridge.'],
  ['Dairy & Bakery', 'UHT Milk', "Olper's Lite Low Fat Diet Milk 1L", "Olper's", '1L Tetra Pak', 290, 335, 48, 'milk', '2027-05-15', 'Only 1.5% fat enriched with calcium and Vitamin D.'],
  ['Dairy & Bakery', 'UHT Milk', "Olper's Pro-Cal High Calcium Milk 1L", "Olper's", '1L Tetra Pak', 300, 350, 42, 'milk', '2027-05-15', 'Fortified high calcium milk supporting strong bone health.'],
  ['Dairy & Bakery', 'UHT Milk', 'Milkpak Standardized UHT Fresh Milk 1L', 'Milkpak', '1L Tetra Pak', 285, 330, 92, 'milk', '2027-05-20', 'Nestle Milkpak pure rich dairy milk trusted nationwide.'],
  ['Dairy & Bakery', 'UHT Milk', 'Milkpak Mini Pack 250ml (Pack of 4)', 'Milkpak', '4 x 250ml', 295, 345, 58, 'milk', '2027-05-20', 'Single serving UHT milk packs ideal for school lunches.'],
  ['Dairy & Bakery', 'UHT Milk', 'Nurpur Full Cream UHT Milk 1 Litre', 'Nurpur', '1L Tetra Pak', 280, 325, 76, 'milk', '2027-05-10', '100% pure Pakistani farm dairy creamy whole milk.'],
  ['Dairy & Bakery', 'Milk & Dairy', 'Prema Pasteurized Fresh Milk Bottle 1L', 'Prema', '1L Bottle', 295, 345, 44, 'milk', '2026-12-20', 'Chilled farm-fresh pasteurized cow milk with zero preservatives.'],
  ['Dairy & Bakery', 'Milk & Dairy', 'Dayfresh Pure Pasteurized Cow Milk 1L', 'Dayfresh', '1L Tetra Pak', 285, 335, 46, 'milk', '2027-04-25', 'Fresh pure dairy farm cow milk for families.'],
  ['Dairy & Bakery', 'Tea Whitener', 'Nestle Everyday Dairy Powder 900g Pouch', 'Nestle', '900g Pouch', 1380, 1620, 56, 'milk', '2027-11-30', 'Khaas instant dairy whitener delivering rich frothy karak chai.'],
  ['Dairy & Bakery', 'Tea Whitener', 'Tarang Liquid Tea Whitener 1 Litre', 'Tarang', '1L Tetra Pak', 250, 295, 68, 'milk', '2027-05-18', 'Special dairy blend bringing bright tea color and thick taste.'],
  ['Dairy & Bakery', 'Yogurt', 'Nestle Plain Natural Yogurt Dahi 400g Cup', 'Nestle', '400g Tub', 170, 215, 54, 'yogurt', '2026-12-24', 'Smooth probiotic set plain curd for raita and daily meals.'],
  ['Dairy & Bakery', 'Yogurt', 'Nestle Sweet & Tasty Yogurt Cup 400g', 'Nestle', '400g Tub', 180, 225, 48, 'yogurt', '2026-12-24', 'Sweet creamy chilled yogurt dessert cup.'],
  ['Dairy & Bakery', 'Yogurt', 'Prema Natural Probiotic Dahi 400g', 'Prema', '400g Tub', 175, 220, 52, 'yogurt', '2026-12-22', 'Thick unflavored natural farm yogurt free from gelatin.'],
  ['Dairy & Bakery', 'Yogurt', 'Prema Mint & Zeera Raita Yogurt 400g', 'Prema', '400g Tub', 185, 230, 42, 'yogurt', '2026-12-22', 'Fresh cumin and garden mint spiced yogurt dip for biryani.'],
  ['Dairy & Bakery', 'Yogurt', 'Dayfresh Chilled Plain Yogurt 450g Tub', 'Dayfresh', '450g Tub', 180, 225, 44, 'yogurt', '2026-12-23', 'Thick fermented farm cow milk dahi.'],
  ['Dairy & Bakery', 'Butter', 'Nurpur Salted Pure Dairy Butter 200g', 'Nurpur', '200g Block', 420, 495, 56, 'butter', '2027-04-15', 'Churned from fresh Pakistani farm cream with light salt.'],
  ['Dairy & Bakery', 'Butter', 'Nurpur Salted Table Butter 100g', 'Nurpur', '100g Block', 220, 260, 62, 'butter', '2027-04-15', 'Breakfast size pure dairy salted butter block.'],
  ['Dairy & Bakery', 'Butter', 'Nurpur Unsalted Baking Butter 200g', 'Nurpur', '200g Block', 425, 500, 40, 'butter', '2027-04-15', 'Pure unsalted sweet cream butter for pastries and cakes.'],
  ['Dairy & Bakery', 'Butter', 'Blue Band Margarine Breakfast Spread 250g', 'Blue Band', '250g Tub', 240, 295, 64, 'butter', '2027-08-15', 'Vitamin A, D and Omega-3 enriched paratha & toast spread.'],
  ['Dairy & Bakery', 'Butter', 'Blue Band Margarine Family Tub 500g', 'Blue Band', '500g Tub', 450, 540, 46, 'butter', '2027-08-15', 'Family size golden soft margarine spread.'],
  ['Dairy & Bakery', 'Butter', 'Haleeb Asli Desi Butter Makhan 200g', 'Haleeb', '200g Block', 395, 470, 38, 'butter', '2027-04-10', 'Traditional countryside churned white dairy makhan.'],
  ['Dairy & Bakery', 'Cheese', 'Adams Mozzarella Pizza Cheese Block 200g', 'Adams', '200g Block', 560, 660, 44, 'cheese', '2027-03-30', 'Pure cow milk mozzarella block with authentic pizza stretch.'],
  ['Dairy & Bakery', 'Cheese', 'Adams Cheddar Cheese Block 200g', 'Adams', '200g Block', 580, 680, 40, 'cheese', '2027-03-30', 'Rich aged sharp golden cheddar cheese block.'],
  ['Dairy & Bakery', 'Cheese', 'Adams Shredded Pizza Cheese Mix 400g', 'Adams', '400g Pouch', 1120, 1320, 36, 'cheese', '2027-03-30', 'Ready-to-bake 50/50 mozzarella and cheddar blend.'],
  ['Dairy & Bakery', 'Cheese', 'Nurpur Cheddar Burger Slices (10 Slices)', 'Nurpur', '200g Pack', 490, 580, 50, 'cheese', '2027-04-10', 'Individually wrapped rich melting cheddar sandwich slices.'],
  ['Dairy & Bakery', 'Cheese', 'Happy Cow Cream Cheese Wedges (8 Portions)', 'Happy Cow', '120g Box', 410, 490, 48, 'cheese', '2027-06-01', 'Creamy spreadable cheese triangles for kids breakfast.'],
  ['Dairy & Bakery', 'Cheese', 'Adams Fresh Paneer Cottage Cheese 200g', 'Adams', '200g Pack', 390, 470, 34, 'cheese', '2027-01-25', 'Soft fresh unsalted curd paneer for palak and karahi.'],
  ['Dairy & Bakery', 'Cream', "Olper's Pure Dairy Whipping Cream 200ml", "Olper's", '200ml Tetra Pak', 190, 235, 58, 'milk', '2027-05-15', 'Thick dairy cream for fruit chaat, handi and frosting.'],
  ['Dairy & Bakery', 'Cream', 'Nestle MilkPak All-Purpose Cream 200ml', 'Milkpak', '200ml Tetra Pak', 195, 240, 64, 'milk', '2027-05-20', 'Silky cooking and dessert cream pack.'],
  ['Dairy & Bakery', 'Cream', 'Haleeb Pure Dairy Cream 200ml', 'Haleeb', '200ml Tetra Pak', 185, 225, 48, 'milk', '2027-05-10', 'Dense creamy dairy topping for desserts and curries.'],
  ['Dairy & Bakery', 'Fresh Bread', 'Dawn Large Milky White Bread Loaf', 'Dawn', '700g Loaf', 175, 215, 76, 'bread', '2026-12-14', 'Soft freshly baked milk-enriched sandwich loaf.'],
  ['Dairy & Bakery', 'Fresh Bread', 'Dawn Plain White Standard Bread', 'Dawn', '500g Loaf', 145, 180, 68, 'bread', '2026-12-14', 'Classic everyday sliced white toast bread.'],
  ['Dairy & Bakery', 'Brown Bread', 'Dawn High Fiber Bran Brown Bread', 'Dawn', '550g Loaf', 175, 215, 54, 'bread', '2026-12-14', 'Whole wheat bran healthy brown bread loaf.'],
  ['Dairy & Bakery', 'Brown Bread', 'Dawn Multi-Grain Seeded Brown Bread', 'Dawn', '600g Loaf', 190, 235, 42, 'bread', '2026-12-14', 'Loaded with flaxseeds, sunflower seeds and cracked wheat.'],
  ['Dairy & Bakery', 'Burger Buns', 'Dawn Sesame Seed Burger Buns (Pack of 4)', 'Dawn', '4 Buns Pack', 135, 170, 62, 'bread', '2026-12-15', 'Soft golden toasted sesame sprinkled burger buns.'],
  ['Dairy & Bakery', 'Burger Buns', 'Dawn Soft Brioche Hot Dog Rolls (4 Pcs)', 'Dawn', '4 Rolls Pack', 125, 155, 48, 'bread', '2026-12-15', 'Long tender bakery rolls for sausages and chicken subs.'],
  ['Dairy & Bakery', 'Burger Buns', 'Bake Time Mini Slider Burger Buns (6 Pcs)', 'Bake Time', '6 Buns Pack', 140, 175, 40, 'bread', '2026-12-15', 'Bite-sized party slider buns.'],
  ['Dairy & Bakery', 'Rusks', 'Dawn Crisp Milky Tea Rusk Pack 300g', 'Dawn', '300g Pack', 140, 175, 66, 'bread', '2027-04-10', 'Double baked crunchy golden rusks ideal for evening chai.'],
  ['Dairy & Bakery', 'Rusks', 'Dawn Saunf Fennel Seed Rusk 300g', 'Dawn', '300g Pack', 140, 175, 58, 'bread', '2027-04-10', 'Aromatic crisp rusks baked with fragrant fennel seeds.'],
  ['Dairy & Bakery', 'Rusks', 'Dawn Whole Wheat Sugar-Free Diet Rusk 250g', 'Dawn', '250g Pack', 155, 190, 44, 'bread', '2027-04-10', 'Zero sugar whole grain crunchy toast for tea drinkers.'],
  ['Dairy & Bakery', 'Rusks', 'Bake Parlor Sweet Vanilla Cake Rusk 300g', 'Bake Parlor', '300g Box', 180, 230, 50, 'cake', '2027-05-01', 'Rich crispy sponge cake rusks for dipping in hot tea.'],
  ['Dairy & Bakery', 'Cake Slices', 'Dawn Plain Butter Fruit Pound Cake 350g', 'Dawn', '350g Loaf', 280, 350, 42, 'cake', '2027-01-15', 'Moist buttery bakery loaf studded with candied fruit peel.'],
  ['Dairy & Bakery', 'Cake Slices', 'Hilal Bake Time Marble Cake Slices (6 Pcs)', 'Hilal', '180g Box', 145, 185, 58, 'cake', '2027-03-10', 'Individually wrapped vanilla-cocoa swirled soft cake slices.'],
  ['Dairy & Bakery', 'Cake Slices', 'Dawn Chocolate Fudge Slice Cake 300g', 'Dawn', '300g Pack', 295, 365, 38, 'cake', '2027-01-15', 'Rich dark chocolate glazed sponge slice pack.'],
  ['Dairy & Bakery', 'Cupcakes', 'Hilal Bake Time Chocolate Center Cupcakes (12)', 'Hilal', '12 Pcs Box', 220, 275, 56, 'cake', '2027-03-20', 'Soft cocoa cupcakes filled with silky chocolate cream.'],
  ['Dairy & Bakery', 'Cupcakes', 'Bake Time Vanilla Strawberry Cupcakes (6 Pcs)', 'Bake Time', '6 Pcs Box', 135, 170, 52, 'cake', '2027-03-20', 'Light sponge cupcakes with sweet strawberry jam core.'],
  ['Dairy & Bakery', 'Fresh Bakery', 'Dawn Shahi Saffron Sheermal Twin Pack', 'Dawn', '2 Pieces', 180, 220, 46, 'bread', '2026-12-16', 'Traditional saffron and ghee sweet Mughlai flatbreads.'],
  ['Dairy & Bakery', 'Fresh Bakery', 'Dawn Authentic Pita Shawarma Bread (5 Pcs)', 'Dawn', '5 Pieces', 145, 180, 54, 'bread', '2026-12-16', 'Soft pocket flatbreads for shawarma wraps and hummus.'],
  ['Dairy & Bakery', 'Fresh Bakery', 'Dawn Chocolate Cream Filled Croissants (4 Pcs)', 'Dawn', '4 Pcs Pack', 210, 265, 42, 'cake', '2027-02-15', 'Flaky golden baked pastry croissants filled with cocoa.'],
  ['Dairy & Bakery', 'Dairy Desserts', 'Laziza Shahi Kheer Dessert Mix 155g', 'Laziza', '155g Box', 120, 150, 68, 'yogurt', '2027-11-30', 'Traditional Pakistani rice pudding mix with crushed pistachios.'],
  ['Dairy & Bakery', 'Dairy Desserts', 'Rafhan Vanilla Flavored Custard Powder 300g', 'Rafhan', '300g Box', 195, 245, 62, 'yogurt', '2028-02-15', 'Silky creamy vanilla custard dessert powder for fruit trifle.'],
  ['Dairy & Bakery', 'Dairy Desserts', 'Nestle Caramel Flavored Milk Pudding (4 Cups)', 'Nestle', '4 x 90g Pack', 240, 295, 36, 'yogurt', '2027-01-20', 'Ready-to-eat chilled milk caramel pudding cups.'],
  ['Dairy & Bakery', 'Farm Eggs', 'Farm Fresh Desi Brown Eggs (Dozen 12 Pcs)', 'Farm Fresh', '12 Eggs Pack', 340, 410, 52, 'eggs', '2026-12-25', 'Organic brown farm eggs rich in natural protein.'],
  ['Dairy & Bakery', 'Farm Eggs', 'Farm Fresh White Eggs Value Crate (30 Pcs)', 'Farm Fresh', '30 Eggs Tray', 710, 840, 38, 'eggs', '2026-12-25', 'Clean graded large white breakfast eggs family tray.'],

  // 5. PERSONAL CARE & BEAUTY (57 items)
  ['Personal Care & Beauty', 'Beauty Soap', 'Lux Velvet Touch Jasmine Beauty Soap 140g', 'Lux', '140g Bar', 130, 160, 88, 'soap', '2028-08-01', 'Floral creamy bath bar infused with jasmine essence and silk oils.'],
  ['Personal Care & Beauty', 'Beauty Soap', 'Lux Soft Glow Rose & Vitamin E Soap 140g', 'Lux', '140g Bar', 130, 160, 84, 'soap', '2028-08-01', 'French rose scented moisturizing skin soap bar.'],
  ['Personal Care & Beauty', 'Beauty Soap', 'Lux Magical Orchid Fragrance Soap 3-Pack', 'Lux', '3 x 140g Pack', 375, 460, 56, 'soap', '2028-08-01', 'Value 3-bar pack with 24hr fine orchid perfume.'],
  ['Personal Care & Beauty', 'Germ Protection Soap', 'Lifebuoy Total 10 Antibacterial Soap 4-Pack', 'Lifebuoy', '4 x 135g Pack', 460, 560, 74, 'soap', '2028-09-01', 'Activ silver shield formula protecting against 10 infection germs.'],
  ['Personal Care & Beauty', 'Germ Protection Soap', 'Lifebuoy Milk Cream Care Soap 135g', 'Lifebuoy', '135g Bar', 125, 155, 82, 'soap', '2028-09-01', 'Mild moisturizing antibacterial bar with milk cream.'],
  ['Personal Care & Beauty', 'Germ Protection Soap', 'Lifebuoy Lemon Fresh Cool Bar 135g', 'Lifebuoy', '135g Bar', 125, 155, 76, 'soap', '2028-09-01', 'Zesty fresh lemon extract purifying shower bar.'],
  ['Personal Care & Beauty', 'Beauty Soap', 'Dove Original Cream Moisturizing Bar 135g', 'Dove', '135g Bar', 235, 290, 68, 'soap', '2028-10-01', 'With 1/4 moisturizing cream leaving skin soft and never dry.'],
  ['Personal Care & Beauty', 'Beauty Soap', 'Dove Pink Rosa Beauty Cream Bar 135g', 'Dove', '135g Bar', 235, 290, 54, 'soap', '2028-10-01', 'Gentle pH-neutral cleansing bar with delicate rose scent.'],
  ['Personal Care & Beauty', 'Antiseptic Care', 'Dettol Original Pine Antiseptic Soap 135g', 'Dettol', '135g Bar', 140, 175, 92, 'soap', '2028-11-01', 'Trusted daily antibacterial protection against 99.9% germs.'],
  ['Personal Care & Beauty', 'Antiseptic Care', 'Dettol Cool Menthol Bath Bar 135g', 'Dettol', '135g Bar', 140, 175, 78, 'soap', '2028-11-01', 'Icy crispy menthol cooling germ-defense soap.'],
  ['Personal Care & Beauty', 'Antiseptic Care', 'Dettol Antiseptic First Aid Liquid 500ml', 'Dettol', '500ml Bottle', 590, 725, 62, 'shampoo', '2029-01-01', 'Classic antiseptic solution for cuts, bathing and hygiene.'],
  ['Personal Care & Beauty', 'Shampoo', 'Head & Shoulders Cool Menthol Shampoo 360ml', 'Head & Shoulders', '360ml Bottle', 740, 910, 58, 'shampoo', '2028-07-01', 'Up to 100% dandruff-free scalp protection with icy menthol.'],
  ['Personal Care & Beauty', 'Shampoo', 'Head & Shoulders Smooth & Silky 360ml', 'Head & Shoulders', '360ml Bottle', 740, 910, 52, 'shampoo', '2028-07-01', 'Tames frizzy hair while eliminating dry scalp flakes.'],
  ['Personal Care & Beauty', 'Shampoo', 'Head & Shoulders Citrus Fresh 360ml', 'Head & Shoulders', '360ml Bottle', 740, 910, 48, 'shampoo', '2028-07-01', 'Deep citrus oil control anti-dandruff shampoo.'],
  ['Personal Care & Beauty', 'Shampoo', 'Sunsilk Black Shine Amla Shampoo 370ml', 'Sunsilk', '370ml Bottle', 640, 780, 66, 'shampoo', '2028-08-01', 'Amla pearl complex delivering radiant glossy black hair.'],
  ['Personal Care & Beauty', 'Shampoo', 'Sunsilk Thick & Long Keratin Shampoo 370ml', 'Sunsilk', '370ml Bottle', 640, 780, 56, 'shampoo', '2028-08-01', 'Keratin yogurt nourishment for fuller dense hair volume.'],
  ['Personal Care & Beauty', 'Shampoo', 'Sunsilk Soft & Smooth 5-Oils Shampoo 370ml', 'Sunsilk', '370ml Bottle', 640, 780, 52, 'shampoo', '2028-08-01', 'Locks in silky moisture for manageable frizz-free hair.'],
  ['Personal Care & Beauty', 'Shampoo', 'Pantene Pro-V Hair Fall Control Shampoo 360ml', 'Pantene', '360ml Bottle', 710, 870, 58, 'shampoo', '2028-09-01', 'Pro-Vitamin nutrient formula strengthening weak strands.'],
  ['Personal Care & Beauty', 'Shampoo', 'Pantene Pro-V Milky Damage Repair 360ml', 'Pantene', '360ml Bottle', 710, 870, 48, 'shampoo', '2028-09-01', 'Intensive moisture sealing split ends and rough cuticles.'],
  ['Personal Care & Beauty', 'Shampoo', 'Dove Intensive Repair Shampoo 340ml', 'Dove', '340ml Bottle', 750, 920, 44, 'shampoo', '2028-09-01', 'Keratin repair actives restoring chemically stressed hair.'],
  ['Personal Care & Beauty', 'Conditioner', 'Pantene Pro-V Silky Smooth Conditioner 180ml', 'Pantene', '180ml Tube', 420, 520, 46, 'shampoo', '2028-09-01', 'Detangling nourishing conditioner for mirror-like shine.'],
  ['Personal Care & Beauty', 'Conditioner', 'Sunsilk Black Shine Conditioner 180ml', 'Sunsilk', '180ml Tube', 380, 470, 48, 'shampoo', '2028-08-01', 'Light nourishing cream conditioner for glossy black hair.'],
  ['Personal Care & Beauty', 'Conditioner', 'Dove Daily Moisture Conditioner 180ml', 'Dove', '180ml Tube', 450, 550, 42, 'shampoo', '2028-10-01', 'Pro-moisture complex smoothing dry strands without heaviness.'],
  ['Personal Care & Beauty', 'Hair Oil', 'Dabur Amla Pure Hair Oil 200ml', 'Dabur', '200ml Bottle', 360, 445, 64, 'shampoo', '2028-11-01', 'Classic gooseberry vitamin C oil strengthening dark roots.'],
  ['Personal Care & Beauty', 'Hair Oil', 'Vatika Enriched Olive & Almond Hair Oil 200ml', 'Vatika', '200ml Bottle', 380, 470, 56, 'shampoo', '2028-11-01', 'Natural olive, almond and cactus blend preventing dryness.'],
  ['Personal Care & Beauty', 'Hair Oil', 'Saeed Ghani 7-Herbal Mughziat Hair Oil 200ml', 'Saeed Ghani', '200ml Bottle', 460, 565, 44, 'shampoo', '2028-06-01', 'Pure herbal oil infused with amla, reetha and shikakai.'],
  ['Personal Care & Beauty', 'Face Wash', 'Garnier Bright Complete Vitamin C Face Wash 100g', 'Garnier', '100g Tube', 410, 510, 58, 'lotion', '2028-07-01', 'Yuzu lemon essence brightening cleanser fading dark spots.'],
  ['Personal Care & Beauty', 'Face Wash', 'Garnier Men Oil Clear Clay Face Wash 100g', 'Garnier', '100g Tube', 420, 520, 48, 'lotion', '2028-07-01', 'Mineral clay and icy menthol deep pore oil control wash.'],
  ['Personal Care & Beauty', 'Face Wash', "Pond's Pure Detox Activated Charcoal Wash 100g", "Pond's", '100g Tube', 410, 505, 52, 'lotion', '2028-08-01', 'Charcoal foam pulling out urban dust and pollution.'],
  ['Personal Care & Beauty', 'Face Wash', 'Nivea Men Dark Spot Reduction Wash 100ml', 'Nivea', '100ml Tube', 490, 610, 42, 'lotion', '2028-09-01', 'Licorice extract oil control daily cleansing gel.'],
  ['Personal Care & Beauty', 'Skin Care', 'Garnier Skin Naturals Micellar Cleansing Water 125ml', 'Garnier', '125ml Bottle', 520, 640, 38, 'lotion', '2028-07-01', 'Gentle all-in-1 makeup remover and skin purifier.'],
  ['Personal Care & Beauty', 'Skin Care', 'Nivea Soft Refreshing Moisturizing Cream 100ml', 'Nivea', '100ml Jar', 490, 610, 54, 'lotion', '2028-10-01', 'Jojoba oil & Vitamin E light cream for face, hands and body.'],
  ['Personal Care & Beauty', 'Skin Care', 'Nivea Creme Classic Blue Tin 150ml', 'Nivea', '150ml Tin', 590, 730, 46, 'lotion', '2028-10-01', 'Rich intensive moisture barrier cream for dry winter skin.'],
  ['Personal Care & Beauty', 'Skin Care', 'Glow & Lovely Advanced Multi-Vitamin Cream 50g', 'Glow & Lovely', '50g Tube', 295, 365, 76, 'lotion', '2028-08-01', 'Daily Vitamin B3 matte finish brightening face cream.'],
  ['Personal Care & Beauty', 'Body Lotion', 'Vaseline Intensive Care Aloe Soothe Lotion 200ml', 'Vaseline', '200ml Bottle', 450, 560, 58, 'lotion', '2028-09-01', 'Non-greasy micro-droplet aloe lotion healing dry skin.'],
  ['Personal Care & Beauty', 'Body Lotion', 'Vaseline Healthy Bright UV Lightening Lotion 200ml', 'Vaseline', '200ml Bottle', 470, 580, 54, 'lotion', '2028-09-01', 'Vitamin B3 brightening daily body lotion.'],
  ['Personal Care & Beauty', 'Skin Care', 'Vaseline 100% Pure Petroleum Jelly 100ml Jar', 'Vaseline', '100ml Jar', 295, 365, 68, 'lotion', '2029-05-01', 'Triple purified skin protectant locking in overnight moisture.'],
  ['Personal Care & Beauty', 'Body Lotion', 'Nivea Express Hydration Body Lotion 250ml', 'Nivea', '250ml Bottle', 580, 720, 44, 'lotion', '2028-10-01', 'Sea minerals fast-absorbing 48hr smooth body lotion.'],
  ['Personal Care & Beauty', 'Body Lotion', 'Dove Rich Nourishment Body Lotion 250ml', 'Dove', '250ml Bottle', 610, 750, 40, 'lotion', '2028-10-01', 'Deep NutriDuo essence restoring silky skin elasticity.'],
  ['Personal Care & Beauty', 'Toothpaste', 'Colgate Total 12 Pro Gum Health Toothpaste 140g', 'Colgate', '140g Tube', 310, 385, 86, 'toothpaste', '2028-10-01', 'Dual zinc and arginine protection against plaque for 12 hours.'],
  ['Personal Care & Beauty', 'Toothpaste', 'Colgate Maximum Cavity Protection Mint 150g', 'Colgate', '150g Tube', 250, 310, 94, 'toothpaste', '2028-10-01', 'Liquid calcium strengthening family fluoride toothpaste.'],
  ['Personal Care & Beauty', 'Toothpaste', 'Sensodyne Rapid Relief Sensitive Toothpaste 100g', 'Sensodyne', '100g Tube', 460, 565, 56, 'toothpaste', '2028-08-01', 'Fast 60-second relief from tooth sensitivity to hot and cold.'],
  ['Personal Care & Beauty', 'Toothpaste', 'Closeup Everfresh Red Hot Clove Gel 140g', 'Closeup', '140g Tube', 260, 325, 74, 'toothpaste', '2028-09-01', 'Anti-germ mouthwash clove gel for 12-hour fresh breath.'],
  ['Personal Care & Beauty', 'Toothbrush', 'Colgate ZigZag Medium Bristle Toothbrush (3-Pack)', 'Colgate', '3 Brushes Pack', 240, 310, 68, 'toothpaste', '2029-12-31', 'Multi-angle cross bristles reaching deep between teeth.'],
  ['Personal Care & Beauty', 'Toothbrush', 'Oral-B Pro-Health Soft Clean Toothbrush (2-Pack)', 'Oral-B', '2 Brushes Pack', 260, 335, 58, 'toothpaste', '2029-12-31', 'CrissCross end-rounded gentle gum massaging bristles.'],
  ['Personal Care & Beauty', 'Toothbrush', 'Sensodyne Extra Soft Sensitive Toothbrush', 'Sensodyne', 'Single Brush', 190, 245, 50, 'toothpaste', '2029-12-31', 'Silky tapered bristles protecting sensitive enamel and gums.'],
  ['Personal Care & Beauty', 'Deodorant', 'Nivea Fresh Active 48h Roll-On Deodorant 50ml', 'Nivea', '50ml Roll-On', 460, 570, 52, 'lotion', '2028-11-01', 'Marine extract fresh masculine antiperspirant roll-on.'],
  ['Personal Care & Beauty', 'Deodorant', 'Nivea Pearl & Beauty Women Roll-On 50ml', 'Nivea', '50ml Roll-On', 460, 570, 48, 'lotion', '2028-11-01', 'Alcohol-free gentle floral roll-on with pearl extracts.'],
  ['Personal Care & Beauty', 'Deodorant', 'Axe Dark Temptation Body Spray 150ml', 'Axe', '150ml Spray', 590, 730, 54, 'lotion', '2028-12-01', 'Smooth dark chocolate & spice 48h refreshing deodorant spray.'],
  ['Personal Care & Beauty', 'Deodorant', 'Rexona Cotton Dry Anti-Perspirant Spray 150ml', 'Rexona', '150ml Spray', 520, 640, 48, 'lotion', '2028-12-01', 'MotionSense technology keeping underarms dry all day.'],
  ['Personal Care & Beauty', 'Shaving & Grooming', 'Gillette Mach 3 Razor with 1 Cartridge', 'Gillette', '1 Razor Handle', 660, 820, 38, 'lotion', '2030-01-01', 'Three precision steel blades with lubricating gel strip.'],
  ['Personal Care & Beauty', 'Shaving & Grooming', 'Gillette Blue 2 Disposable Razors (5 Pack)', 'Gillette', '5 Razors Pack', 295, 365, 66, 'lotion', '2030-01-01', 'Twin blades with aloe vera comfort strip.'],
  ['Personal Care & Beauty', 'Shaving & Grooming', 'Gillette Regular Foamy Shaving Cream 200ml', 'Gillette', '200ml Can', 490, 610, 44, 'lotion', '2028-09-01', 'Rich extra thick shaving foam preventing razor irritation.'],
  ['Personal Care & Beauty', 'Hand Hygiene', 'Dettol Original Instant Hand Sanitizer 50ml', 'Dettol', '50ml Bottle', 175, 220, 62, 'shampoo', '2028-05-01', 'On-the-go rinse-free 99.9% germ defense hand gel.'],
  ['Personal Care & Beauty', 'Skin Care', 'Saeed Ghani Husn-e-Yousuf Herbal Cream 60g', 'Saeed Ghani', '60g Jar', 340, 425, 40, 'lotion', '2028-03-01', 'Traditional botanical skincare cream enriched with saffron & rose.'],
  ['Personal Care & Beauty', 'Hand Wash', 'Dettol Skincare Moisturizing Liquid Hand Wash 200ml', 'Dettol', '200ml Pump Bottle', 310, 385, 72, 'soap', '2028-11-01', 'pH balanced antibacterial liquid hand soap with moisturizing glycerin.'],
  ['Personal Care & Beauty', 'Hand Wash', 'Lifebuoy Total 10 Pump Liquid Hand Wash 200ml', 'Lifebuoy', '200ml Pump Bottle', 280, 350, 76, 'soap', '2028-11-01', 'Rapid germ-defense foaming liquid pump soap for sinks.'],

  // 6. HOUSEHOLD CLEANING & SUPPLIES (55 items)
  ['Household Cleaning & Supplies', 'Washing Powder', 'Surf Excel Quick Wash Detergent Powder 1kg', 'Surf Excel', '1kg Pouch', 520, 630, 88, 'detergent', '2028-10-01', 'Super fine stain remover powder dissolving swiftly in water.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Surf Excel Quick Wash Detergent 500g Pack', 'Surf Excel', '500g Pouch', 270, 330, 96, 'detergent', '2028-10-01', 'Everyday collar and cuff enzyme stain lifting powder.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Surf Excel Matic Front Load Detergent 1kg', 'Surf Excel', '1kg Box', 680, 830, 46, 'detergent', '2028-10-01', 'Low-foam high efficiency formula for front load automatic washers.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Surf Excel Matic Top Load Detergent 1kg', 'Surf Excel', '1kg Pouch', 640, 780, 50, 'detergent', '2028-10-01', 'Fast stain dissolving grains engineered for top-load machines.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Ariel Complete Fragrance Laundry Powder 1kg', 'Ariel', '1kg Pouch', 510, 620, 82, 'detergent', '2028-10-01', 'Deep fiber cleaning removing stubborn grease and mud in 1 wash.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Ariel Downy Fresh Scent Detergent 1kg', 'Ariel', '1kg Pouch', 520, 630, 74, 'detergent', '2028-10-01', 'Brilliant fabric whiteness infused with soothing floral fragrance.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Ariel Original Washing Powder 500g', 'Ariel', '500g Pouch', 265, 325, 86, 'detergent', '2028-10-01', 'Concentrated stain-fighting detergent powder pack.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Bonus Tristar Active Detergent Powder 1kg', 'Bonus', '1kg Pouch', 280, 345, 76, 'detergent', '2028-09-01', 'Economy high foaming lemon power laundry detergent.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Bonus Tristar Economy Powder 500g', 'Bonus', '500g Pouch', 145, 180, 84, 'detergent', '2028-09-01', 'Value daily laundry powder with active optical brighteners.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Wheel 2-in-1 Lemon & Jasmine Detergent 1kg', 'Wheel', '1kg Pouch', 255, 315, 72, 'detergent', '2028-09-01', 'Fresh lemon grease cutter paired with soothing jasmine perfume.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Wheel Clean & Fresh Detergent 500g', 'Wheel', '500g Pouch', 135, 168, 80, 'detergent', '2028-09-01', 'Affordable clean-wash detergent powder pack.'],
  ['Household Cleaning & Supplies', 'Washing Powder', 'Brite Maximum Power Oxygen Detergent 1kg', 'Brite', '1kg Pouch', 310, 385, 62, 'detergent', '2028-09-01', 'Active oxygen bleach keeping white fabrics dazzlingly bright.'],
  ['Household Cleaning & Supplies', 'Dishwashing', 'Vim Lemon Concentrated Dishwash Gel 500ml', 'Vim', '500ml Bottle', 290, 360, 68, 'cleaner', '2028-11-01', '100 lemons grease cutting power safe on non-stick cookware.'],
  ['Household Cleaning & Supplies', 'Dishwashing', 'Vim Neem Antibacterial Dishwash Bar (3-Pack)', 'Vim', '3 x 125g Bars', 155, 195, 74, 'cleaner', '2028-11-01', 'Natural neem and lemon anti-odor utensil cleaning bars.'],
  ['Household Cleaning & Supplies', 'Dishwashing', 'Lemon Max Concentrated Dishwash Liquid 750ml', 'Lemon Max', '750ml Bottle', 350, 430, 78, 'cleaner', '2028-10-01', 'Thick grease-buster dish gel leaving crystal glassware sparkling.'],
  ['Household Cleaning & Supplies', 'Dishwashing', 'Lemon Max Dishwashing Refill Pouch 450ml', 'Lemon Max', '450ml Pouch', 220, 275, 82, 'cleaner', '2028-10-01', 'Economical liquid dish soap refill pouch.'],
  ['Household Cleaning & Supplies', 'Dishwashing', 'Lemon Max Long Anti-Grease Dish Bar (3-Pack)', 'Lemon Max', '3 Bars Pack', 160, 200, 90, 'cleaner', '2028-10-01', 'Long-lasting firm bar cutting through heavy ghee and oil.'],
  ['Household Cleaning & Supplies', 'Dishwashing', 'Fairy Original Clean Dishwashing Liquid 450ml', 'Fairy', '450ml Bottle', 420, 520, 42, 'cleaner', '2028-12-01', 'Ultra concentrated foam cutting grease on every single plate.'],
  ['Household Cleaning & Supplies', 'Toilet Cleaner', 'Harpic Power Plus 10X Toilet Cleaner 1L', 'Harpic', '1L Bottle', 480, 590, 86, 'cleaner', '2028-12-01', 'Heavy duty disinfectant gel killing 99.9% germs and limescale.'],
  ['Household Cleaning & Supplies', 'Toilet Cleaner', 'Harpic Power Plus Toilet Cleaner 500ml', 'Harpic', '500ml Bottle', 260, 325, 84, 'cleaner', '2028-12-01', 'Bent nozzle applicator targeting stains deep under toilet rims.'],
  ['Household Cleaning & Supplies', 'Toilet Cleaner', 'Harpic Citrus Active Fresh Toilet Gel 750ml', 'Harpic', '750ml Bottle', 390, 480, 62, 'cleaner', '2028-12-01', 'Fresh citrus deodorizing bathroom toilet cleaner.'],
  ['Household Cleaning & Supplies', 'Toilet Cleaner', 'Harpic Flushmatic Blue Rim Block (2 Pack)', 'Harpic', '2 x 50g Pack', 295, 365, 52, 'cleaner', '2028-10-01', 'Automatic blue hygiene release with every cistern flush.'],
  ['Household Cleaning & Supplies', 'Floor & Surface Cleaner', 'Dettol All-in-One Pine Floor Cleaner 1L', 'Dettol', '1L Bottle', 560, 690, 64, 'cleaner', '2028-11-01', 'Kills 99.9% bacteria leaving marble and tiles streak-free.'],
  ['Household Cleaning & Supplies', 'Floor & Surface Cleaner', 'Dettol Citrus Burst Surface Cleaner 1L', 'Dettol', '1L Bottle', 560, 690, 58, 'cleaner', '2028-11-01', 'Refreshing lemon scent disinfectant for kitchens and floors.'],
  ['Household Cleaning & Supplies', 'Floor Cleaner', 'Finis Black Heavy Duty Phenyl Disinfectant 1L', 'Finis', '1L Bottle', 205, 260, 56, 'cleaner', '2029-01-01', 'Concentrated coal-tar germicide phenyl for drains and courtyards.'],
  ['Household Cleaning & Supplies', 'Floor Cleaner', 'Finis White Pine Scented Floor Phenyl 1L', 'Finis', '1L Bottle', 210, 265, 60, 'cleaner', '2029-01-01', 'Milky pine scented disinfectant emulsifying smoothly in mop water.'],
  ['Household Cleaning & Supplies', 'Floor Cleaner', 'Finis Perfumed Lavender Floor Wash 1L', 'Finis', '1L Bottle', 225, 280, 52, 'cleaner', '2029-01-01', 'Long lasting floral disinfectant mopping solution.'],
  ['Household Cleaning & Supplies', 'Glass Cleaner', 'Colin Glass & Mirror Trigger Spray 500ml', 'Colin', '500ml Spray', 290, 360, 62, 'cleaner', '2028-12-01', 'Streak-free shine booster for mirrors, dining glass and LCD frames.'],
  ['Household Cleaning & Supplies', 'Glass Cleaner', 'Glint Ammonia-Free Glass Cleaner Spray 500ml', 'Glint', '500ml Spray', 260, 325, 48, 'cleaner', '2028-12-01', 'Fast evaporating crystal clear window and car glass cleaner.'],
  ['Household Cleaning & Supplies', 'Floor & Bleach', 'Clorox Regular Liquid Bleach Disinfectant 1L', 'Clorox', '1L Bottle', 280, 350, 54, 'cleaner', '2028-08-01', 'Whitens laundry and sanitizes bathrooms against viruses.'],
  ['Household Cleaning & Supplies', 'Floor & Bleach', 'Robin Ultra Liquid Fabric Blue Brightener 150ml', 'Robin', '150ml Bottle', 110, 140, 68, 'detergent', '2029-01-01', 'Optical brightener restoring dazzling white brilliance to cottons.'],
  ['Household Cleaning & Supplies', 'Fabric Softener', 'Comfort Blue Morning Fresh Softener 800ml', 'Comfort', '800ml Bottle', 550, 690, 44, 'detergent', '2028-10-01', 'Conditioning rinse keeping garments soft and static-free.'],
  ['Household Cleaning & Supplies', 'Fabric Softener', 'Comfort Lily Pink Floral Softener 800ml', 'Comfort', '800ml Bottle', 550, 690, 42, 'detergent', '2028-10-01', '14-day fresh blossom scent fabric conditioner.'],
  ['Household Cleaning & Supplies', 'Fabric Softener', 'Downy Sunrise Fresh Concentrate 900ml', 'Downy', '900ml Pouch', 620, 760, 36, 'detergent', '2028-10-01', 'Anti-wrinkle perfume pearl fabric softener refill.'],
  ['Household Cleaning & Supplies', 'Garbage Bags', 'Al-Madina Heavy Duty Trash Bags 30x40 (30 Pcs)', 'Al-Madina', '30 Bags Roll', 320, 400, 66, 'cleaner', '2030-01-01', 'Leakproof tear-resistant black kitchen bin liners.'],
  ['Household Cleaning & Supplies', 'Garbage Bags', 'Al-Madina Drawstring Garbage Bags Large (20 Pcs)', 'Al-Madina', '20 Bags Roll', 290, 365, 58, 'cleaner', '2030-01-01', 'Convenient tie-strap heavy trash sacks.'],
  ['Household Cleaning & Supplies', 'Garbage Bags', 'Al-Madina Small Dustbin Liners Roll (50 Pcs)', 'Al-Madina', '50 Bags Roll', 190, 240, 64, 'cleaner', '2030-01-01', 'Ideal size liners for bedroom and bathroom waste baskets.'],
  ['Household Cleaning & Supplies', 'Tissue Paper', 'Rose Petal Pop-Up Facial Tissues 200 Sheets', 'Rose Petal', '200 Sheets Box', 190, 240, 88, 'tissue', '2030-01-01', 'Ultra soft 2-ply 100% virgin pulp hygienic facial tissues.'],
  ['Household Cleaning & Supplies', 'Tissue Paper', 'Rose Petal Zzoop Everyday Tissue Box 150 Sheets', 'Rose Petal', '150 Sheets Box', 150, 190, 92, 'tissue', '2030-01-01', 'Soft absorbent tissues for dining rooms, desks and cars.'],
  ['Household Cleaning & Supplies', 'Tissue Paper', 'Rose Petal Bathroom Toilet Rolls (4-Roll Pack)', 'Rose Petal', '4 Rolls Pack', 340, 420, 64, 'tissue', '2030-01-01', 'Quilted 3-ply flushable plush bathroom tissue rolls.'],
  ['Household Cleaning & Supplies', 'Tissue Paper', 'Tulip Soft White Facial Tissue Pack 100 Sheets', 'Tulip', '100 Sheets Box', 90, 115, 76, 'tissue', '2030-01-01', 'Value everyday soft pocket and table tissues.'],
  ['Household Cleaning & Supplies', 'Kitchen Towels', 'Rose Petal Maxob Kitchen Towel Rolls (2-Pack)', 'Rose Petal', '2 Rolls Pack', 245, 310, 68, 'tissue', '2030-01-01', 'High oil-absorption textured paper towel rolls for frying.'],
  ['Household Cleaning & Supplies', 'Kitchen Towels', 'Rose Petal Maxob Jumbo Kitchen Roll (Single)', 'Rose Petal', '1 Jumbo Roll', 190, 240, 60, 'tissue', '2030-01-01', 'Extra sheets embossed thick absorbent kitchen paper roll.'],
  ['Household Cleaning & Supplies', 'Kitchen Towels', 'Fay Multi-Purpose Kitchen Napkin Rolls (2 Pcs)', 'Fay', '2 Rolls Pack', 220, 280, 50, 'tissue', '2030-01-01', 'Perforated heavy wet-strength kitchen wiping sheets.'],
  ['Household Cleaning & Supplies', 'Sponges & Scrubbers', 'Scotch-Brite Heavy Duty Scrub Sponge (3-Pack)', 'Scotch-Brite', '3 Sponges Pack', 150, 190, 78, 'cleaner', '2030-01-01', 'Dual-action thick yellow sponge with tough green scouring pad.'],
  ['Household Cleaning & Supplies', 'Sponges & Scrubbers', 'Scotch-Brite Non-Scratch Non-Stick Sponge (2-Pack)', 'Scotch-Brite', '2 Sponges Pack', 160, 200, 56, 'cleaner', '2030-01-01', 'Safe gentle blue wave scrubber protecting Teflon cookware.'],
  ['Household Cleaning & Supplies', 'Sponges & Scrubbers', 'Scotch-Brite Stainless Steel Mesh Scrubber (2-Pack)', 'Scotch-Brite', '2 Coils Pack', 130, 165, 72, 'cleaner', '2030-01-01', 'Rust-free heavy coiled steel mesh for burnt steel pots.'],
  ['Household Cleaning & Supplies', 'Cleaning Brushes', 'Scotch-Brite Hard Bristle Tile & Floor Brush', 'Scotch-Brite', '1 Brush', 320, 410, 44, 'cleaner', '2030-01-01', 'Ergonomic grip angled scrub brush for bathroom tile grout.'],
  ['Household Cleaning & Supplies', 'Cleaning Brushes', 'Al-Madina Toilet Bowl Brush with Holder Stand', 'Al-Madina', '1 Set', 290, 370, 40, 'cleaner', '2030-01-01', 'Stiff 360-degree bristles with enclosed drip cup holder.'],
  ['Household Cleaning & Supplies', 'Cleaning Brushes', 'Al-Madina Long Handle Cotton Mop Wiper', 'Al-Madina', '1 Mop Unit', 390, 495, 36, 'cleaner', '2030-01-01', 'Thick absorbent cotton loop mop with steel pole.'],
  ['Household Cleaning & Supplies', 'Cleaning Brushes', 'Al-Madina Heavy Rubber Floor Squeegee 24-Inch', 'Al-Madina', '1 Wiper', 290, 370, 42, 'cleaner', '2030-01-01', 'Dual foam rubber blade drying marble floors swiftly.'],
  ['Household Cleaning & Supplies', 'Pest Control', 'Mortein PowerGard Mosquito Killer Spray 400ml', 'Mortein', '400ml Aerosol', 480, 590, 58, 'cleaner', '2028-11-01', 'Fast knockdown aerosol protecting families against dengue mosquitoes.'],
  ['Household Cleaning & Supplies', 'Pest Control', 'Mortein All-Insect Crawling Killer Spray 400ml', 'Mortein', '400ml Aerosol', 480, 590, 50, 'cleaner', '2028-11-01', 'Targeted nozzle killing cockroaches, ants and spiders.'],
  ['Household Cleaning & Supplies', 'Air Fresheners', 'Air Wick Lavender Meadow Room Spray 300ml', 'Air Wick', '300ml Spray', 420, 520, 48, 'cleaner', '2028-12-01', 'Odor neutralizing mist leaving living rooms fresh.'],
  ['Household Cleaning & Supplies', 'Shoe Care', 'Kiwi Classic Black Shoe Wax Polish 50ml', 'Kiwi', '50ml Tin', 130, 165, 64, 'cleaner', '2029-06-01', 'Natural carnauba wax polish nourishing black leather dress shoes.'],

  // 7. FROZEN & READY-TO-COOK FOODS (55 items)
  ['Frozen & Ready-to-Cook Foods', 'Frozen Nuggets', "K&N's Crispy Tempura Chicken Nuggets 900g", "K&N's", '900g Jumbo Box', 1140, 1390, 54, 'nuggets', '2027-08-15', 'All white breast meat nuggets in crispy golden tempura batter.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Nuggets', "K&N's Chicken Tempura Nuggets 450g", "K&N's", '450g Pack', 620, 760, 64, 'nuggets', '2027-08-15', 'Convenient snack pack breaded tender chicken breast nuggets.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Nuggets', 'Menu Fun Shapes Chicken Nuggets 500g', 'Menu Foods', '500g Pouch', 560, 690, 48, 'nuggets', '2027-07-20', 'Kid-friendly crispy golden crumbed chicken nuggets.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Nuggets', 'Sabroso Crispy Breaded Chicken Nuggets 450g', 'Sabroso', '450g Box', 580, 710, 52, 'nuggets', '2027-07-25', 'Juicy halal farm poultry breast nuggets.'],
  ['Frozen & Ready-to-Cook Foods', 'Chicken Fries', 'Sufi Crispy Peppered Chicken Fries 500g', 'Sufi Frozen', '500g Pouch', 520, 650, 46, 'nuggets', '2027-07-15', 'Crunchy seasoned chicken strips shaped like fries for dipping.'],
  ['Frozen & Ready-to-Cook Foods', 'Chicken Fries', "K&N's Fiery Chicken Popcorn & Fries 500g", "K&N's", '500g Pack', 640, 790, 44, 'nuggets', '2027-08-10', 'Crunchy pepper-spiced white meat chicken fry fingers.'],
  ['Frozen & Ready-to-Cook Foods', 'Chicken Fries', 'Menu Crispy Chicken Tender Strips 500g', 'Menu Foods', '500g Box', 650, 790, 42, 'nuggets', '2027-07-20', 'Panko crumbed tenderloin chicken strips ready in 4 minutes.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Parathas', 'Dawn Plain Frozen Parathas Value 20-Pack', 'Dawn Foods', '20 Parathas Pack', 680, 820, 68, 'bread', '2027-06-30', 'Flaky multi-layered parathas ready on tawa in 3 minutes.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Parathas', 'Dawn Whole Wheat Desi Parathas 5-Pack', 'Dawn Foods', '5 Parathas Pack', 220, 270, 60, 'bread', '2027-06-30', 'High fiber healthy wheat flour frozen layered parathas.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Parathas', 'Dawn Lachha Crispy Layered Parathas 10-Pack', 'Dawn Foods', '10 Parathas Pack', 380, 470, 52, 'bread', '2027-06-30', 'Spiral crispy flaky parathas ideal with tea and kababs.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Parathas', 'Menu Aloo Stuffed Punjabi Paratha 4-Pack', 'Menu Foods', '4 Parathas Pack', 240, 295, 44, 'bread', '2027-06-15', 'Spiced potato & coriander stuffed breakfast parathas.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Parathas', 'Dawn Chicken Keema Stuffed Paratha 4-Pack', 'Dawn Foods', '4 Parathas Pack', 295, 365, 38, 'bread', '2027-06-15', 'Savory minced chicken filled pan-fry parathas.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Samosas', 'Dawn Chicken & Vegetable Samosas (12 Pcs)', 'Dawn Foods', '12 Pcs Box', 440, 540, 54, 'nuggets', '2027-07-10', 'Crispy pastry triangles stuffed with spiced chicken shreds.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Samosas', 'Dawn Punjabi Aloo Matar Samosas (12 Pcs)', 'Dawn Foods', '12 Pcs Box', 360, 440, 50, 'nuggets', '2027-07-10', 'Traditional cumin potato and green pea filled cocktail samosas.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Samosas', 'Menu Crispy Chicken Mini Samosas (15 Pcs)', 'Menu Foods', '15 Pcs Pouch', 460, 570, 46, 'nuggets', '2027-07-15', 'Tea-time golden crispy savory snack triangles.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', "K&N's Shami Kabab Tender Chicken (12 Pcs)", "K&N's", '12 Kababs Pack', 640, 790, 52, 'nuggets', '2027-08-20', 'Lentil and minced chicken traditional pan-fry patties.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', "K&N's Mughlai Chicken Seekh Kabab (10 Pcs)", "K&N's", '10 Kebabs Pack', 660, 820, 48, 'nuggets', '2027-08-20', 'Char-grilled aromatic minced chicken skewers.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', "K&N's Chapli Kabab Traditional (8 Pcs)", "K&N's", '8 Kababs Pack', 680, 840, 40, 'nuggets', '2027-08-20', 'Coarse spiced Peshawari patties with pomegranate seeds.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', 'Menu Crunchy Chicken Gola Kababs (12 Pcs)', 'Menu Foods', '12 Pcs Box', 590, 730, 44, 'nuggets', '2027-07-25', 'Juicy spiced round chicken meatballs ready to grill.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', 'PK Frozen Mutton Shami Kababs (12 Pcs)', 'PK Frozen', '12 Pcs Pack', 780, 960, 32, 'nuggets', '2027-07-15', 'Tender goat mutton and chana daal homestyle kababs.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', 'PK Frozen Beef Chapli Kababs (8 Pcs)', 'PK Frozen', '8 Pcs Pack', 720, 890, 34, 'nuggets', '2027-07-15', 'Spiced minced beef patties for burgers and naans.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Kebabs', 'Big Bird Chicken Kofta Meatballs 500g', 'Big Bird', '500g Pouch', 540, 670, 38, 'nuggets', '2027-07-20', 'Seasoned minced poultry balls for rich curry or BBQ.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Pizza', 'Dawn Chicken Tikka Thin Crust Frozen Pizza 350g', 'Dawn Foods', '350g Box', 520, 640, 40, 'pizza', '2027-06-25', 'Stone-baked crust topped with mozzarella and smoky chicken tikka.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Pizza', 'Dawn Margherita & Cheese Frozen Pizza 320g', 'Dawn Foods', '320g Box', 480, 590, 36, 'pizza', '2027-06-25', 'Rich tomato herb sauce with double mozzarella blend.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Pizza', 'Menu Pepperoni & Jalapeno Mini Pizzas (4 Pcs)', 'Menu Foods', '4 Pcs Box', 490, 610, 42, 'pizza', '2027-07-05', 'Quick oven-baked snack pizzas for kids and movie nights.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Vegetables', 'Opa Frozen Sweet Green Peas Matar 400g', 'Opa', '400g Pouch', 210, 265, 54, 'fries', '2027-11-15', 'Flash-frozen crisp sweet garden peas locked at peak harvest.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Vegetables', 'Opa Frozen Golden Sweet Corn Kernels 400g', 'Opa', '400g Pouch', 230, 285, 50, 'fries', '2027-11-15', 'Tender sweet yellow corn kernels for soups and salads.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Vegetables', 'Opa Frozen Mixed Veg (Peas, Carrots, Beans) 400g', 'Opa', '400g Pouch', 220, 275, 48, 'fries', '2027-11-15', 'Pre-chopped stir-fry and pulao vegetable medley.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Vegetables', 'Farm Fresh Frozen Cut Spinach Palak Cube 500g', 'Farm Fresh', '500g Pouch', 185, 235, 38, 'fries', '2027-10-20', 'Washed blanched spinach cubes ready for palak paneer.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Chicken', "K&N's Boneless Chicken Breast Diced Cubes 1kg", "K&N's", '1kg Pouch', 1080, 1290, 42, 'chicken', '2027-08-25', 'Individually quick frozen lean halal breast cubes.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Chicken', "K&N's Skinless Chicken Drumsticks Pack 1kg", "K&N's", '1kg Pouch', 840, 1020, 44, 'chicken', '2027-08-25', 'Cleaned tender broiler drumsticks ready for oven roast or broast.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Chicken', 'Sabroso Frozen Whole Chicken Boneless Fillets 1kg', 'Sabroso', '1kg Pack', 920, 1110, 46, 'chicken', '2027-07-30', 'Halal chilled frozen lean skinless poultry fillets.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Chicken', 'Sabroso Frozen Hot & Spicy Wings 800g', 'Sabroso', '800g Box', 880, 1080, 40, 'chicken', '2027-07-30', 'Marinated spicy chili glazed party chicken wings.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Chicken', 'Big Bird Crunchy Chicken Zingster Fillets 600g', 'Big Bird', '600g Box', 750, 920, 38, 'chicken', '2027-07-20', 'Extra spicy crispy coated burger fillets.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Fish', 'Indus Fishery Frozen Rahu Fish Clean Steaks 1kg', 'Indus Fishery', '1kg Pack', 690, 850, 32, 'fish', '2027-06-20', 'Flash-frozen clean freshwater Rahu fish round steaks.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Fish', 'Karachi Harbor Frozen Fish Finger Crumbed 400g', 'Karachi Harbor', '400g Box', 590, 730, 36, 'fish', '2027-07-15', 'Crispy golden breaded boneless white fish fingers.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Fish', 'Karachi Harbor Deveined Tiger Prawns 500g', 'Karachi Harbor', '500g Pouch', 1150, 1390, 24, 'fish', '2027-06-30', 'Cleaned peeled tail-on coastal Gulf tiger prawns.'],
  ['Frozen & Ready-to-Cook Foods', 'French Fries', 'Opa Classic Straight Cut French Fries 1kg', 'Opa', '1kg Pouch', 480, 595, 68, 'fries', '2027-12-15', 'Pre-blanched crispy golden potato fries for deep or air fryer.'],
  ['Frozen & Ready-to-Cook Foods', 'French Fries', 'Opa Crispy Crinkle Cut Fries Family 1kg', 'Opa', '1kg Pouch', 495, 615, 54, 'fries', '2027-12-15', 'Deep ridge crispy potatoes holding ketchup & sauces.'],
  ['Frozen & Ready-to-Cook Foods', 'French Fries', 'Opa Seasoned Masala Coated French Fries 750g', 'Opa', '750g Pouch', 450, 560, 52, 'fries', '2027-12-15', 'Garlic paprika seasoned restaurant-style crispy fries.'],
  ['Frozen & Ready-to-Cook Foods', 'Ice Cream', "Wall's Selection Mango Classic Ice Cream Tub 1.5L", 'Walls', '1.5L Tub', 690, 850, 44, 'icecream', '2027-08-01', 'Creamy golden Chaunsa mango family ice cream tub.'],
  ['Frozen & Ready-to-Cook Foods', 'Ice Cream', "Wall's Cornetto Double Chocolate Cone", 'Walls', '110ml Cone', 115, 145, 76, 'icecream', '2027-08-01', 'Crunchy wafer cone filled with dark chocolate swirls and nuts.'],
  ['Frozen & Ready-to-Cook Foods', 'Ice Cream', "Wall's Magnum Classic Vanilla Almond Stick", 'Walls', '90ml Bar', 220, 275, 58, 'icecream', '2027-08-01', 'Velvety vanilla bean ice cream coated in thick cracking Belgian chocolate.'],
  ['Frozen & Ready-to-Cook Foods', 'Ice Cream', "Wall's Feast Crackle Chocolate Bar 90ml", 'Walls', '90ml Bar', 105, 135, 72, 'icecream', '2027-08-01', 'Rich chocolate core wrapped in crisp chocolate-almond shell.'],
  ['Frozen & Ready-to-Cook Foods', 'Ice Cream', 'Hico Belgian Chocolate Tub 1 Litre', 'Hico', '1L Tub', 640, 790, 36, 'icecream', '2027-07-15', '100% pure dairy cream rich Belgian cocoa ice cream.'],
  ['Frozen & Ready-to-Cook Foods', 'Ice Cream', 'Hico Zafran Pista Badam Kulfa Tub 1L', 'Hico', '1L Tub', 680, 840, 34, 'icecream', '2027-07-15', 'Traditional slow-simmered condensed milk, saffron & pistachio kulfa.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Desserts', "Wall's Paddle Pop Rainbow Kids Stick", 'Walls', '60ml Stick', 55, 75, 84, 'icecream', '2027-08-01', 'Colorful fruity swirling frozen milk treat.'],
  ['Frozen & Ready-to-Cook Foods', 'Frozen Desserts', 'Omung Lassi Traditional Frozen Kulfa Sticks (6)', 'Omung', '6 Sticks Box', 280, 350, 42, 'icecream', '2027-07-10', 'Classic Pakistani cardamom malai kulfa ice sticks.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', 'Dawn Crispy Chicken Spring Rolls (12 Pcs)', 'Dawn Foods', '12 Pcs Box', 460, 560, 50, 'nuggets', '2027-07-10', 'Crunchy thin pastry rolls stuffed with chicken and cabbage.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', 'Dawn Crunchy Chicken Burger Patties (12 Pcs)', 'Dawn Foods', '12 Patties Box', 710, 880, 44, 'nuggets', '2027-07-20', 'Crispy golden breaded patties sized perfectly for burger buns.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', 'Menu Chicken Popcorn Crispy Bites 500g', 'Menu Foods', '500g Pouch', 580, 720, 46, 'nuggets', '2027-07-20', 'Tender bite-sized seasoned crispy chicken poppers.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', "K&N's Tikka Chunks Ready-to-Cook 500g", "K&N's", '500g Pack', 720, 890, 42, 'chicken', '2027-08-20', 'Chargrilled seasoned chicken breast pieces for wraps and pizzas.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', 'Sufi Frozen Chicken Cheese Balls 500g', 'Sufi Frozen', '500g Pouch', 640, 780, 36, 'nuggets', '2027-07-15', 'Golden breaded chicken spheres with molten cheddar core.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', 'Dawn Mozzarella Cheese Breaded Sticks 400g', 'Dawn Foods', '400g Box', 540, 670, 32, 'fries', '2027-07-05', 'Crispy herb-crusted stretchy cheese appetizer sticks.'],
  ['Frozen & Ready-to-Cook Foods', 'Ready-to-Cook Snacks', 'Sabroso Frozen Halal Chicken Franks 500g', 'Sabroso', '500g Pack', 490, 620, 40, 'chicken', '2027-07-30', 'Smoked chicken hot dog sausages ready for frying or grilling.'],

  // 8. CONFECTIONERY & CHOCOLATES (55 items)
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Cadbury Dairy Milk Classic Silk Bar 60g', 'Cadbury', '60g Bar', 240, 295, 86, 'chocolate', '2027-11-15', 'Rich smooth creamy glass-and-a-half milk chocolate bar.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Cadbury Dairy Milk Roast Almond Bar 60g', 'Cadbury', '60g Bar', 250, 310, 74, 'chocolate', '2027-11-15', 'Smooth milk chocolate studded with crunchy roasted almonds.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Cadbury Dairy Milk Fruit & Nut Bar 60g', 'Cadbury', '60g Bar', 250, 310, 68, 'chocolate', '2027-11-15', 'Milk chocolate blended with juicy raisins and chopped nuts.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Cadbury Dairy Milk Bubbly Aerated 50g', 'Cadbury', '50g Bar', 220, 275, 62, 'chocolate', '2027-11-15', 'Light melt-in-mouth bubbly aerated milk chocolate bar.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Cadbury Dairy Milk Crackle Rice Crisp 55g', 'Cadbury', '55g Bar', 235, 290, 58, 'chocolate', '2027-11-15', 'Creamy milk chocolate packed with crunchy toasted rice crisps.'],
  ['Confectionery & Chocolates', 'Wafer Chocolates', 'KitKat 4-Finger Milk Chocolate Bar 41.5g', 'KitKat', '41.5g Bar', 160, 200, 96, 'chocolate', '2027-10-30', 'Crispy 4-finger baked wafer covered in smooth Nestle chocolate.'],
  ['Confectionery & Chocolates', 'Wafer Chocolates', 'KitKat Chunky Hazelnut Single Bar 40g', 'KitKat', '40g Bar', 175, 220, 72, 'chocolate', '2027-10-30', 'Thick crispy wafer core layered with smooth hazelnut praline.'],
  ['Confectionery & Chocolates', 'Wafer Chocolates', 'KitKat Dark 70% Cocoa 4-Finger Bar 41.5g', 'KitKat', '41.5g Bar', 180, 225, 54, 'chocolate', '2027-10-30', 'Rich dark chocolate coating crisp wafer fingers.'],
  ['Confectionery & Chocolates', 'Filled Chocolate', 'Snickers Peanut Caramel Chocolate Bar 50g', 'Snickers', '50g Bar', 195, 245, 84, 'chocolate', '2027-11-20', 'Roasted peanuts, nougat and caramel wrapped in milk chocolate.'],
  ['Confectionery & Chocolates', 'Filled Chocolate', 'Snickers Crisp Almond Bar 40g', 'Snickers', '40g Bar', 195, 245, 58, 'chocolate', '2027-11-20', 'Crunchy almond caramel nougat bar.'],
  ['Confectionery & Chocolates', 'Filled Chocolate', 'Mars Classic Nougat Caramel Bar 51g', 'Mars', '51g Bar', 195, 245, 76, 'chocolate', '2027-11-20', 'Silky whipped malt nougat topped with rich caramel in chocolate.'],
  ['Confectionery & Chocolates', 'Filled Chocolate', 'Bounty Moist Coconut Twin Bar 57g', 'Bounty', '57g Bar', 205, 255, 68, 'chocolate', '2027-11-20', 'Tender shredded tropical coconut enrobed in thick milk chocolate.'],
  ['Confectionery & Chocolates', 'Filled Chocolate', 'Twix Twin Caramel Biscuit Bar 50g', 'Twix', '50g Bar', 195, 245, 72, 'chocolate', '2027-11-20', 'Crisp shortbread cookie fingers topped with golden caramel.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Galaxy Smooth Milk Silk Chocolate 80g', 'Galaxy', '80g Bar', 320, 395, 62, 'chocolate', '2027-12-01', 'Extra silky smooth European-style melting milk chocolate.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Galaxy Crispy Hazelnut & Caramel 80g', 'Galaxy', '80g Bar', 330, 410, 54, 'chocolate', '2027-12-01', 'Velvety Galaxy chocolate with caramelized hazelnut crunch.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Toblerone Swiss Honey Almond Bar 100g', 'Toblerone', '100g Bar', 480, 595, 48, 'chocolate', '2028-01-15', 'Iconic triangular Swiss milk chocolate with honey & almond nougat.'],
  ['Confectionery & Chocolates', 'Chocolate Bars', 'Toblerone Dark Swiss Chocolate Bar 100g', 'Toblerone', '100g Bar', 495, 610, 34, 'chocolate', '2028-01-15', 'Rich bittersweet dark Swiss chocolate peaks with almond nougat.'],
  ['Confectionery & Chocolates', 'Candy Coated Chocolate', "M&M's Milk Chocolate Candy Pouch 45g", "M&M's", '45g Pouch', 210, 265, 72, 'candy', '2027-11-10', 'Colorful crisp sugar shells filled with real milk chocolate.'],
  ['Confectionery & Chocolates', 'Candy Coated Chocolate', "M&M's Roasted Peanut Bag 45g", "M&M's", '45g Pouch', 220, 275, 64, 'candy', '2027-11-10', 'Whole crunchy peanut cores wrapped in colorful chocolate shells.'],
  ['Confectionery & Chocolates', 'Kids Chocolate', 'Kinder Joy Surprise Egg with Toy 20g', 'Kinder', '20g Egg', 210, 265, 86, 'chocolate', '2027-09-30', 'Milky cocoa hazelnut cream with crispy wafer balls and surprise toy.'],
  ['Confectionery & Chocolates', 'Kids Chocolate', 'Kinder Bueno Hazelnut Cream Twin 43g', 'Kinder', '43g Pack', 240, 295, 74, 'chocolate', '2027-10-15', 'Delicate crispy wafer filled with smooth hazelnut milky cream.'],
  ['Confectionery & Chocolates', 'Kids Chocolate', 'Kinder Schoko-Bons Crispy Bites 46g', 'Kinder', '46g Pouch', 260, 325, 48, 'chocolate', '2027-10-15', 'Milk chocolate bites filled with hazelnut chips & milk cream.'],
  ['Confectionery & Chocolates', 'Wafer Chocolates', 'Cadbury Perk Glucose Wafer Bar (Pack of 6)', 'Cadbury', '6 Bars Pack', 145, 180, 82, 'chocolate', '2027-10-20', 'Light crunchy crispy glucose wafers coated in Dairy Milk.'],
  ['Confectionery & Chocolates', 'Wafer Chocolates', 'Cadbury 5 Star Caramel Nougat Bar (Pack of 5)', 'Cadbury', '5 Bars Pack', 165, 205, 66, 'chocolate', '2027-10-20', 'Chewy caramel and chocolate center bar.'],
  ['Confectionery & Chocolates', 'Chocolate Gift Box', 'Ferrero Rocher Golden Hazelnut Praline (16 Pcs)', 'Ferrero', '200g Gift Box', 1450, 1790, 26, 'chocolate', '2027-10-01', 'Roasted whole hazelnut in creamy filling and wafer shell.'],
  ['Confectionery & Chocolates', 'Local Chocolate', 'Candyland Now Crunchy Caramel Nougat 30g', 'Candyland', '12 Bars Box', 280, 350, 56, 'chocolate', '2027-09-15', 'Classic Pakistani peanut-caramel nougat chocolate bars.'],
  ['Confectionery & Chocolates', 'Local Chocolate', 'Candyland Paradise Coconut Chocolate (12 Bars)', 'Candyland', '12 Bars Box', 280, 350, 52, 'chocolate', '2027-09-15', 'Sweet coconut-filled milk chocolate snack bars.'],
  ['Confectionery & Chocolates', 'Local Chocolate', 'You Milk Chocolate Peanut Bar (Box of 12)', 'You Chocolate', '12 Bars Box', 310, 385, 48, 'chocolate', '2027-09-10', 'Crisp milk chocolate topped with roasted crunchy peanuts.'],
  ['Confectionery & Chocolates', 'Candy', 'Candyland Chilli Mili Spicy Tangy Candy Pouch', 'Candyland', '200g Pouch', 145, 185, 84, 'candy', '2028-02-01', 'Iconic tangy tamarind and red chili chewy candy treats.'],
  ['Confectionery & Chocolates', 'Candy', 'Candyland Fanty Citrus Orange Candy Pouch', 'Candyland', '200g Pouch', 145, 185, 76, 'candy', '2028-02-01', 'Vitamin C rich juicy orange fruit flavored chewy candies.'],
  ['Confectionery & Chocolates', 'Candy', 'Candyland ABC Fruit Hard Boiled Candies 250g', 'Candyland', '250g Pouch', 165, 210, 62, 'candy', '2028-04-01', 'Colorful assorted mango, strawberry, lemon & pineapple sweets.'],
  ['Confectionery & Chocolates', 'Candy', 'BP Menthol Strong Cough Drops (Pack of 24)', 'BP Candy', '24 Drops Pack', 150, 190, 74, 'candy', '2028-06-01', 'Cooling eucalyptus and menthol soothing throat lozenges.'],
  ['Confectionery & Chocolates', 'Candy', 'Halls Honey Lemon Soothing Candy Pack', 'Halls', '10 Sticks Box', 320, 395, 48, 'candy', '2028-05-01', 'Refreshing honey lemon menthol vapor action lozenges.'],
  ['Confectionery & Chocolates', 'Lollipops', 'Chupa Chups Assorted Fruit Lollipops (10 Pcs)', 'Chupa Chups', '10 Pops Pack', 240, 295, 78, 'candy', '2028-03-01', 'Assorted strawberry, cola and orange creamy pops on sticks.'],
  ['Confectionery & Chocolates', 'Lollipops', 'Candyland Jungle Pop Sour Lollipops (12 Pcs)', 'Candyland', '12 Pops Pack', 145, 185, 72, 'candy', '2028-02-15', 'Tangy mango, raspberry and lime swirl lollipops.'],
  ['Confectionery & Chocolates', 'Lollipops', 'Hilal Ring Pop Fruit Candy Rings (10 Pcs)', 'Hilal', '10 Rings Box', 160, 200, 64, 'candy', '2028-01-20', 'Wearable gem-shaped fruit hard candy lollipops for kids.'],
  ['Confectionery & Chocolates', 'Chewing Gum', 'Hilal Ding Dong Fruit Bubble Gum (24 Pcs Box)', 'Hilal', '24 Pieces Box', 130, 165, 92, 'candy', '2028-01-15', 'Classic fruity big-bubble chewing gum packs.'],
  ['Confectionery & Chocolates', 'Chewing Gum', 'Hilal FreshUp Spearmint Liquid Gum (20 Pcs)', 'Hilal', '20 Packs Box', 130, 165, 84, 'candy', '2028-01-15', 'Liquid menthol center filled spearmint breath freshening gum.'],
  ['Confectionery & Chocolates', 'Chewing Gum', 'Orbit Sugarfree Peppermint Gum (Pack of 6)', 'Orbit', '6 Packs Strip', 240, 300, 66, 'candy', '2028-06-01', 'Dentist-endorsed crisp peppermint sugar-free pellet gum.'],
  ['Confectionery & Chocolates', 'Chewing Gum', 'Trident Tropical Twist Sugarfree Gum (Pack)', 'Trident', '5 Packs', 290, 360, 52, 'candy', '2028-06-01', 'Fruity long-lasting flavor sugarless chewing gum.'],
  ['Confectionery & Chocolates', 'Chewing Gum', 'Mentos Pure Fresh Spearmint Gum Bottle 60g', 'Mentos', '45 Pieces Jar', 260, 325, 58, 'candy', '2028-07-01', 'Car-holder cup jar of crunchy green tea mint chewing gums.'],
  ['Confectionery & Chocolates', 'Eclairs', 'Cadbury Choclairs Gold Caramel Chocolate 300g', 'Cadbury', '300g Jar', 380, 470, 54, 'chocolate', '2028-01-15', 'Chewy golden caramel shell hiding a rich Dairy Milk center.'],
  ['Confectionery & Chocolates', 'Eclairs', 'Candyland Eclairs Gold Milk Toffee 250g Bag', 'Candyland', '250g Pouch', 210, 265, 68, 'candy', '2028-01-15', 'Velvety butterscotch caramel chews with chocolate core.'],
  ['Confectionery & Chocolates', 'Eclairs', 'Hilal Choco Caramel Eclairs Pouch 250g', 'Hilal', '250g Pouch', 195, 245, 62, 'candy', '2028-01-15', 'Classic party bag chocolate-centered chewy eclairs.'],
  ['Confectionery & Chocolates', 'Jelly Sweets', 'Candyland Jelly Cool Assorted Bears Box', 'Candyland', '200g Box', 145, 185, 76, 'candy', '2028-02-01', 'Soft chewy halal fruit gummy bears in strawberry and lemon.'],
  ['Confectionery & Chocolates', 'Jelly Sweets', 'Candyland Sour Belts Rainbow Fruit Jellies', 'Candyland', '180g Box', 165, 210, 64, 'candy', '2028-02-01', 'Tangy sugar-dusted colorful rainbow gummy ribbons.'],
  ['Confectionery & Chocolates', 'Jelly Sweets', 'Haribo Goldbears Halal Gummy Candy 160g', 'Haribo', '160g Bag', 340, 420, 48, 'candy', '2028-05-01', 'Iconic German halal certified fruit flavor gummy bears.'],
  ['Confectionery & Chocolates', 'Jelly Sweets', 'Hilal Juicy Jelly Cups Tropical Box (18 Pcs)', 'Hilal', '18 Cups Jar', 210, 265, 58, 'candy', '2028-01-20', 'Chilled fruity mango, lychee and grape mini jelly cups.'],
  ['Confectionery & Chocolates', 'Toffees', "Mitchell's Classic Golden Milk Toffees 500g", "Mitchell's", '500g Bag', 310, 385, 52, 'candy', '2028-03-01', 'Authentic rich boiled butter-milk caramel toffees since 1933.'],
  ['Confectionery & Chocolates', 'Toffees', "Mitchell's Jubilee Assorted Cream Toffees 400g", "Mitchell's", '400g Jar', 295, 365, 44, 'candy', '2028-03-01', 'Assorted coffee, mint and milk fudge heritage toffees.'],
  ['Confectionery & Chocolates', 'Toffees', 'Alpenliebe Rich Caramel Cream Toffees Bag', 'Alpenliebe', '220g Pouch', 195, 245, 60, 'candy', '2028-02-20', 'Smooth slow-melting milky caramel sweets.'],
  ['Confectionery & Chocolates', 'Toffees', 'Kopiko Coffee Hard & Chewy Candy Bag 150g', 'Kopiko', '150g Pouch', 210, 265, 66, 'candy', '2028-04-10', 'Made with real volcanic coffee bean extract for instant alert boost.'],
  ['Confectionery & Chocolates', 'Mints & Drops', 'Mentos Mint Chewy Dragees Roll (Pack of 5)', 'Mentos', '5 Rolls Pack', 180, 225, 74, 'candy', '2028-05-01', 'Crisp cool mint shell covering chewy refreshing core.'],
  ['Confectionery & Chocolates', 'Marshmallows', 'Candyland Fluffy Pink & White Marshmallows 150g', 'Candyland', '150g Pouch', 165, 210, 56, 'candy', '2027-11-20', 'Halal soft pillowy vanilla-strawberry marshmallows for hot cocoa.'],
  ['Confectionery & Chocolates', 'Chocolate Spread', 'Nutella Hazelnut Cocoa Spread Jar 350g', 'Nutella', '350g Glass Jar', 820, 990, 42, 'chocolate', '2027-10-15', 'Creamy roasted hazelnut chocolate breakfast toast spread.'],

  // 9. BABY CARE & KIDS PRODUCTS (55 items)
  ['Baby Care & Kids Products', 'Baby Diapers', 'Pampers Active Baby Dry Diapers Size 3 Midi (44 Pcs)', 'Pampers', '44 Diapers Pack', 1850, 2250, 48, 'baby', '2029-12-31', 'Ultra absorbent magic gel channels keeping baby dry for 12 hours.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Pampers Active Baby Diapers Size 4 Maxi (40 Pcs)', 'Pampers', '40 Diapers Pack', 1890, 2290, 46, 'baby', '2029-12-31', 'Extra stretchable side cuffs protecting babies 9-14kg.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Pampers Active Baby Diapers Size 5 Junior (36 Pcs)', 'Pampers', '36 Diapers Pack', 1920, 2320, 40, 'baby', '2029-12-31', 'Overnight leakage barrier diapers for active toddlers.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Pampers Pants Easy-On Size 4 Maxi (38 Pants)', 'Pampers', '38 Pants Pack', 1950, 2360, 42, 'baby', '2029-12-31', '360-degree soft waistband pull-up diaper pants.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Pampers Newborn Premium Care Size 1 (24 Pcs)', 'Pampers', '24 Diapers Pack', 1120, 1360, 52, 'baby', '2029-12-31', 'Feather-soft umbilical cord friendly diapers for newborns.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Huggies Dry Comfort Diapers Size 3 Midi (44 Pcs)', 'Huggies', '44 Diapers Pack', 1780, 2150, 44, 'baby', '2029-12-31', 'Breathable quick-dry layer keeping delicate baby skin rash-free.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Huggies Dry Comfort Diapers Size 4 Maxi (40 Pcs)', 'Huggies', '40 Diapers Pack', 1820, 2190, 42, 'baby', '2029-12-31', 'Snug stretchy waistband for comfortable daytime play.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Huggies Wonder Pants Pull-Up Size 5 (36 Pcs)', 'Huggies', '36 Pants Pack', 1860, 2240, 38, 'baby', '2029-12-31', 'Bubble bed cushion technology preventing thigh chafing.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Molfix Pure & Soft Baby Diapers Size 4 (40 Pcs)', 'Molfix', '40 Diapers Pack', 1580, 1920, 46, 'baby', '2029-12-31', 'Organic cotton & bamboo extract soft diaper pack.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Canbebe Super Absorbent Diapers Size 4 (38 Pcs)', 'Canbebe', '38 Diapers Pack', 1480, 1790, 50, 'baby', '2029-12-31', 'Locks wetness quickly with flexible leak guards.'],
  ['Baby Care & Kids Products', 'Baby Diapers', 'Bona Papa Extra Dry Economy Diapers Size 3 (50 Pcs)', 'Bona Papa', '50 Diapers Pack', 1350, 1650, 54, 'baby', '2029-12-31', 'Value everyday Pakistani baby diaper pack.'],
  ['Baby Care & Kids Products', 'Baby Wipes', 'Pampers Sensitive Baby Wipes (52 Wipes Pack)', 'Pampers', '52 Wipes Pack', 390, 480, 74, 'baby', '2028-11-01', 'Fragrance-free alcohol-free pure water wipes for newborns.'],
  ['Baby Care & Kids Products', 'Baby Wipes', 'Huggies Pure Clean Baby Wipes (56 Wipes)', 'Huggies', '56 Wipes Pack', 380, 470, 68, 'baby', '2028-11-01', 'Thick natural fiber wipes gently cleaning delicate bottoms.'],
  ['Baby Care & Kids Products', 'Baby Wipes', 'Mothercare Aloe Vera Baby Wipes (72 Wipes)', 'Mothercare', '72 Wipes Pack', 420, 520, 54, 'baby', '2028-10-01', 'Soothing chamomile and aloe enriched daily wipes.'],
  ['Baby Care & Kids Products', 'Baby Wipes', 'Shield Fresh & Pure Baby Wipes (80 Wipes)', 'Shield', '80 Wipes Pack', 310, 390, 64, 'baby', '2028-10-01', 'Value flip-lid pack keeping baby wipes moist until the last sheet.'],
  ['Baby Care & Kids Products', 'Baby Lotion', "Johnson's Pink Baby Moisturizing Lotion 200ml", "Johnson's", '200ml Bottle', 560, 690, 58, 'lotion', '2028-12-01', 'Clinically proven mild coconut oil formula nourishing baby skin 24h.'],
  ['Baby Care & Kids Products', 'Baby Lotion', "Johnson's CottonTouch Newborn Face & Body Lotion 200ml", "Johnson's", '200ml Bottle', 640, 790, 44, 'lotion', '2028-12-01', 'Blended with real cotton fibers for ultra-light newborn care.'],
  ['Baby Care & Kids Products', 'Baby Lotion', 'Aveeno Baby Daily Moisture Fragrance-Free Lotion 227g', 'Aveeno', '227g Tube', 1150, 1420, 28, 'lotion', '2028-11-01', 'Natural colloidal oatmeal soothing sensitive dry baby skin.'],
  ['Baby Care & Kids Products', 'Baby Lotion', 'Mothercare All We Know Baby Lotion 300ml', 'Mothercare', '300ml Bottle', 690, 850, 36, 'lotion', '2028-10-01', 'Hypoallergenic olive oil and chamomile hydrating baby milk.'],
  ['Baby Care & Kids Products', 'Baby Shampoo', "Johnson's No More Tears Gold Baby Shampoo 200ml", "Johnson's", '200ml Bottle', 540, 665, 62, 'shampoo', '2028-12-01', 'As gentle to the eyes as pure water for soft shiny baby hair.'],
  ['Baby Care & Kids Products', 'Baby Shampoo', "Johnson's Shiny Drops Kids Conditioner Spray 200ml", "Johnson's", '200ml Spray', 590, 725, 42, 'shampoo', '2028-12-01', 'Argan oil and silk proteins detangling kids hair effortlessly.'],
  ['Baby Care & Kids Products', 'Baby Shampoo', 'Sebamed Baby Extra Mild Children Shampoo 250ml', 'Sebamed', '250ml Bottle', 1180, 1450, 26, 'shampoo', '2028-10-01', 'pH 5.5 soap-free tear-free scalp cleanser for delicate infants.'],
  ['Baby Care & Kids Products', 'Baby Shampoo', 'Himalaya Gentle Baby Tear-Free Shampoo 200ml', 'Himalaya', '200ml Bottle', 460, 570, 48, 'shampoo', '2028-11-01', 'Hibiscus and chickpea natural softening infant shampoo.'],
  ['Baby Care & Kids Products', 'Baby Soap', "Johnson's Baby Soft Milk & Rice Bath Bar 100g", "Johnson's", '100g Bar', 175, 220, 76, 'soap', '2028-12-01', 'Enriched with milk proteins and vitamin E for supple skin.'],
  ['Baby Care & Kids Products', 'Baby Soap', "Johnson's Blossoms Fresh Baby Soap 100g", "Johnson's", '100g Bar', 165, 210, 68, 'soap', '2028-12-01', 'Clinically mild moisturizing bath bar with gentle scent.'],
  ['Baby Care & Kids Products', 'Baby Soap', 'Himalaya Gentle Baby Olive Oil Bar 125g', 'Himalaya', '125g Bar', 180, 225, 54, 'soap', '2028-11-01', 'Olive oil and almond butter soap keeping baby skin hydrated.'],
  ['Baby Care & Kids Products', 'Baby Soap', 'Mothercare Mild Baby Bath Milk Bar 100g', 'Mothercare', '100g Bar', 210, 260, 46, 'soap', '2028-10-01', 'Dermatologically tested hypoallergenic newborn soap bar.'],
  ['Baby Care & Kids Products', 'Baby Powder', "Johnson's Classic Blossom Baby Powder 200g", "Johnson's", '200g Bottle', 460, 570, 64, 'lotion', '2029-05-01', 'Cornstarch based moisture absorbing powder keeping creases dry.'],
  ['Baby Care & Kids Products', 'Baby Powder', "Johnson's Cooling Cucumber Baby Powder 200g", "Johnson's", '200g Bottle', 480, 590, 50, 'lotion', '2029-05-01', 'Prickly heat relief cooling talcum-free baby powder.'],
  ['Baby Care & Kids Products', 'Baby Powder', 'Shield Cool & Dry Prickly Heat Baby Powder 150g', 'Shield', '150g Bottle', 280, 350, 56, 'lotion', '2029-04-01', 'Soothing zinc oxide summer heat powder for infants.'],
  ['Baby Care & Kids Products', 'Baby Oil', "Johnson's Pure Mineral Baby Oil Pink 200ml", "Johnson's", '200ml Bottle', 580, 715, 58, 'lotion', '2029-03-01', 'Locks in 10x more moisture on wet skin during baby massage.'],
  ['Baby Care & Kids Products', 'Baby Oil', "Johnson's Bedtime Lavender Baby Oil 200ml", "Johnson's", '200ml Bottle', 610, 750, 44, 'lotion', '2029-03-01', 'NaturalCalm soothing aroma preparing baby for peaceful sleep.'],
  ['Baby Care & Kids Products', 'Baby Oil', 'Himalaya Pure Almond Baby Massage Oil 200ml', 'Himalaya', '200ml Bottle', 540, 665, 42, 'lotion', '2028-12-01', 'Olive oil and winter cherry herbal bone-strengthening massage oil.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Nestle Cerelac Wheat & Milk Infant Cereal 350g', 'Nestle', '350g Box', 690, 840, 66, 'baby', '2027-11-30', 'Iron-fortified smooth weaning cereal for babies 6+ months.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Nestle Cerelac 3 Fruits & Wheat Cereal 350g', 'Nestle', '350g Box', 720, 880, 58, 'baby', '2027-11-30', 'Apple, banana and orange flavored nutritious baby cereal.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Nestle Cerelac Rice & Chicken Vegetable 350g', 'Nestle', '350g Box', 740, 895, 48, 'baby', '2027-11-30', 'Savory balanced meal cereal for babies 8+ months.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Nestle Lactogen Stage 1 Infant Milk Formula 400g', 'Nestle', '400g Box', 1480, 1790, 42, 'baby', '2027-10-15', 'Starter spray-dried infant formula with probiotic L. reuteri.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Nestle Nido 1+ Fortigrow Growing-Up Milk 390g', 'Nestle', '390g Pouch', 980, 1190, 62, 'milk', '2027-12-01', 'Specially fortified milk powder supporting immunity for 1-3 yrs.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Nestle Nido 3+ Honey Growth Milk 900g Tin', 'Nestle', '900g Tin', 2180, 2650, 38, 'milk', '2027-12-01', 'Prebiotic DHA and calcium nutrition for school-going kids.'],
  ['Baby Care & Kids Products', 'Baby Food', 'Gerber Apple Banana Organic Baby Puree Pouch 99g', 'Gerber', '99g Pouch', 320, 395, 50, 'baby', '2027-08-20', '100% pure fruit puree spout pouch with zero added sugar.'],
  ['Baby Care & Kids Products', 'Feeding Bottles', 'Philips Avent Anti-Colic Baby Feeder 260ml', 'Philips Avent', '260ml Bottle', 1350, 1680, 34, 'baby', '2030-01-01', 'BPA-free air-vent valve bottle reducing colic and gas discomfort.'],
  ['Baby Care & Kids Products', 'Feeding Bottles', 'Shield Premium BPA-Free Wide Neck Feeder 250ml', 'Shield', '250ml Bottle', 420, 530, 58, 'baby', '2030-01-01', 'Crystal clear shatterproof polypropylene bottle with soft nipple.'],
  ['Baby Care & Kids Products', 'Feeding Bottles', 'Farlin Silicone Soft Spout Feeding Bottle 180ml', 'Farlin', '180ml Bottle', 490, 610, 46, 'baby', '2030-01-01', 'Graduated infant feeder bottle with orthodontic silicone teat.'],
  ['Baby Care & Kids Products', 'Feeding Bottles', 'Shield Anti-Colic Soft Silicone Teats (2-Pack)', 'Shield', '2 Nipples Pack', 195, 250, 68, 'baby', '2030-01-01', 'Replacement medium-flow soft food grade silicone bottle nipples.'],
  ['Baby Care & Kids Products', 'Feeding Bottles', 'Shield 2-in-1 Bottle & Nipple Cleaning Brush', 'Shield', '1 Brush Set', 210, 270, 52, 'baby', '2030-01-01', 'Sponge-tipped swivel brush keeping baby feeders spotless.'],
  ['Baby Care & Kids Products', 'Baby Tissues', 'Rose Petal Baby Soft Mini Pocket Tissues (6x10)', 'Rose Petal', '6 Packs', 135, 175, 76, 'tissue', '2030-01-01', 'Extra gentle lotion-soft 3-ply tissues for infant runny noses.'],
  ['Baby Care & Kids Products', 'Baby Tissues', 'Tulip Ultra Mild Unscented Baby Box Tissues 100s', 'Tulip', '100 Sheets Box', 110, 145, 64, 'tissue', '2030-01-01', 'Lint-free pure pulp facial tissues safe for sensitive newborn skin.'],
  ['Baby Care & Kids Products', 'Baby Creams', 'Sudocrem Antiseptic Nappy Rash Healing Cream 125g', 'Sudocrem', '125g Jar', 880, 1090, 44, 'lotion', '2028-11-01', 'Zinc oxide soothing barrier cream healing diaper rash rapidly.'],
  ['Baby Care & Kids Products', 'Baby Creams', 'Desitin Daily Defense Zinc Diaper Cream 113g', 'Desitin', '113g Tube', 920, 1140, 34, 'lotion', '2028-10-01', 'Pediatrician recommended creamy wetness barrier paste.'],
  ['Baby Care & Kids Products', 'Baby Creams', 'Vaseline Pure Baby Protecting Jelly 100ml', 'Vaseline', '100ml Jar', 340, 425, 56, 'lotion', '2029-05-01', 'Light baby powder scented jelly locking out diaper moisture.'],
  ['Baby Care & Kids Products', 'Baby Care Essentials', 'Shield Soft Bristle Baby Hair Brush & Comb Set', 'Shield', '2-Pc Set', 240, 310, 48, 'baby', '2030-01-01', 'Rounded comb teeth protecting tender baby scalp.'],
  ['Baby Care & Kids Products', 'Baby Care Essentials', 'Shield Safety Baby Nail Clipper & Scissors Kit', 'Shield', '1 Kit', 220, 285, 44, 'baby', '2030-01-01', 'Curved blunt-tip blades for safe infant nail trimming.'],
  ['Baby Care & Kids Products', 'Baby Care Essentials', 'Shield Orthodontic Silicone Baby Pacifier Soother', 'Shield', '1 Pacifier', 230, 295, 52, 'baby', '2030-01-01', 'Ventilated orthodontic shield supporting natural jaw growth.'],
  ['Baby Care & Kids Products', 'Kids Toothcare', 'Colgate Kids Minions Berry Toothpaste 50g', 'Colgate', '50g Tube', 195, 245, 64, 'toothpaste', '2028-09-01', 'Gentle fluoride berry flavored gel encouraging brushing.'],
  ['Baby Care & Kids Products', 'Kids Toothcare', 'Oral-B Kids Soft Bristle Cartoon Toothbrush', 'Oral-B', '1 Brush', 210, 265, 58, 'toothpaste', '2030-01-01', 'Cushioned small brush head for children ages 3-7 years.'],

  // 10. KITCHEN, HOME & DAILY ESSENTIALS (60 items - includes Stationery & Miscellaneous)
  ['Kitchen, Home & Daily Essentials', 'Disposable Plates', 'Al-Madina Heavy Foam Disposable Plates 9-Inch (25)', 'Al-Madina', '25 Plates Pack', 240, 310, 74, 'kitchen', '2030-01-01', 'Sturdy grease-proof white disposable dinner plates for parties.'],
  ['Kitchen, Home & Daily Essentials', 'Disposable Plates', 'EcoServe Biodegradable Sugarcane Plates 10-Inch (20)', 'EcoServe', '20 Plates Pack', 295, 375, 52, 'kitchen', '2030-01-01', 'Microwave-safe sturdy bagasse compartment dinner plates.'],
  ['Kitchen, Home & Daily Essentials', 'Disposable Plates', 'Al-Madina Biryani Partition Meal Boxes with Lid (20)', 'Al-Madina', '20 Boxes Pack', 380, 480, 46, 'kitchen', '2030-01-01', 'Food-grade hinged takeout meal trays for events & picnics.'],
  ['Kitchen, Home & Daily Essentials', 'Disposable Cups', 'Al-Madina Disposable Clear Cold Drink Cups 250ml (50)', 'Al-Madina', '50 Cups Pack', 180, 235, 86, 'kitchen', '2030-01-01', 'Crack-resistant clear plastic cups for water & soft drinks.'],
  ['Kitchen, Home & Daily Essentials', 'Disposable Cups', 'Al-Madina Kraft Paper Hot Chai Cups 180ml (50)', 'Al-Madina', '50 Cups Pack', 220, 285, 78, 'kitchen', '2030-01-01', 'Thick insulated paper cups preventing hand burn for hot tea.'],
  ['Kitchen, Home & Daily Essentials', 'Disposable Cups', 'Al-Madina Disposable Plastic Spoons & Forks (50 Pcs)', 'Al-Madina', '50 Cutlery Pack', 130, 170, 92, 'kitchen', '2030-01-01', 'Heavy-weight white disposable cutlery combo pack.'],
  ['Kitchen, Home & Daily Essentials', 'Plastic Containers', 'Lock&Seal Airtight Plastic Food Containers (Set of 3)', 'Lock&Seal', '3 Containers Set', 490, 620, 48, 'kitchen', '2030-01-01', 'BPA-free microwave-safe silicone lock fridge containers.'],
  ['Kitchen, Home & Daily Essentials', 'Plastic Containers', 'Toyo Nasic Airtight Dry Spice & Daal Jar 1.5L', 'Toyo Nasic', '1.5L Container', 240, 310, 56, 'kitchen', '2030-01-01', 'Clear stackable pantry organizer canister with screw lid.'],
  ['Kitchen, Home & Daily Essentials', 'Plastic Containers', 'Lock&Seal Deep Freezer Meat Storage Tubs (4-Pack)', 'Lock&Seal', '4 x 1L Set', 420, 540, 42, 'kitchen', '2030-01-01', 'Crack-proof sub-zero freezer storage boxes for leftovers.'],
  ['Kitchen, Home & Daily Essentials', 'Aluminium Foil', 'Diamond Heavy Duty Aluminium Foil Roll 37.5 SqFt', 'Diamond', '1 Foil Roll', 320, 410, 74, 'kitchen', '2030-01-01', 'Heat-retaining food grade kitchen foil for BBQ, grilling & naan.'],
  ['Kitchen, Home & Daily Essentials', 'Aluminium Foil', 'Al-Madina Catering Aluminium Foil Jumbo Roll 75 SqFt', 'Al-Madina', '75 SqFt Roll', 540, 680, 48, 'kitchen', '2030-01-01', 'Extra wide thick kitchen foil with serrated cutter box.'],
  ['Kitchen, Home & Daily Essentials', 'Aluminium Foil', 'Al-Madina Foil Baking & Roasting Trays (Pack of 5)', 'Al-Madina', '5 Trays Pack', 260, 330, 56, 'kitchen', '2030-01-01', 'Oven-ready heavy aluminium pans for lasagne and roast chicken.'],
  ['Kitchen, Home & Daily Essentials', 'Cling Film', 'Diamond Clear PVC Cling Food Wrap Film 100 SqFt', 'Diamond', '100 SqFt Roll', 250, 320, 68, 'kitchen', '2030-01-01', 'Self-clinging airtight clear film keeping cut fruits fresh.'],
  ['Kitchen, Home & Daily Essentials', 'Cling Film', 'Al-Madina Baking Butter Parchment Paper Roll 10m', 'Al-Madina', '10m Roll', 210, 270, 58, 'kitchen', '2030-01-01', 'Non-stick silicone coated parchment paper for oven baking.'],
  ['Kitchen, Home & Daily Essentials', 'Cling Film', 'Ziploc Quart Resealable Freezer Bags (20 Pcs)', 'Ziploc', '20 Bags Box', 290, 370, 54, 'kitchen', '2030-01-01', 'Double zipper lock airtight storage bags for marination & snacks.'],
  ['Kitchen, Home & Daily Essentials', 'Kitchen Utensils', 'ChefSteel Stainless Steel Slotted Frying Turner', 'ChefSteel', '1 Spatula', 260, 340, 44, 'kitchen', '2030-01-01', 'Rustproof food-grade steel spatula with heat-safe grip.'],
  ['Kitchen, Home & Daily Essentials', 'Kitchen Utensils', 'ChefSteel Silicone Non-Stick Basting Brush & Spatula', 'ChefSteel', '2-Pc Set', 280, 360, 46, 'kitchen', '2030-01-01', 'Heat-resistant 230C seamless silicone cooking spatula set.'],
  ['Kitchen, Home & Daily Essentials', 'Kitchen Utensils', 'ChefSteel Sharp Stainless Paring & Veg Knife (2 Pcs)', 'ChefSteel', '2 Knives Pack', 310, 395, 48, 'kitchen', '2030-01-01', 'Precision serrated blade knives for effortless vegetable slicing.'],
  ['Kitchen, Home & Daily Essentials', 'Kitchen Utensils', 'ChefSteel Heavy Wire Balloon Whisk & Peeler Combo', 'ChefSteel', '2-Pc Set', 240, 310, 50, 'kitchen', '2030-01-01', 'Ergonomic egg whisk and swivel stainless vegetable peeler.'],
  ['Kitchen, Home & Daily Essentials', 'Kitchen Utensils', 'ChefSteel Plastic Kitchen Cutting Chopping Board', 'ChefSteel', 'Medium Board', 320, 415, 38, 'kitchen', '2030-01-01', 'Anti-slip textured hygienic food prep board.'],
  ['Kitchen, Home & Daily Essentials', 'Storage Boxes', 'Toyo Nasic Clear Multi-Utility Storage Crate 12L', 'Toyo Nasic', '12L Crate', 590, 740, 34, 'kitchen', '2030-01-01', 'Snap-lock handles heavy polypropylene home organizer box.'],
  ['Kitchen, Home & Daily Essentials', 'Storage Boxes', 'Toyo Nasic Fridge Egg & Bottle Organizer Bin', 'Toyo Nasic', '1 Organizer', 340, 435, 42, 'kitchen', '2030-01-01', 'Pull-out clear PET refrigerator shelf pantry caddy.'],
  ['Kitchen, Home & Daily Essentials', 'Storage Boxes', 'Al-Madina Stackable Wardrobe Toy Storage Box 20L', 'Al-Madina', '20L Box', 780, 980, 28, 'kitchen', '2030-01-01', 'Dust-proof latched closet storage trunk with hinged lid.'],
  ['Kitchen, Home & Daily Essentials', 'Batteries', 'Energizer Max Alkaline AA Batteries (Pack of 4)', 'Energizer', '4 AA Cells', 420, 520, 74, 'batteries', '2031-12-31', 'PowerSeal technology preventing leaks in remotes and toys.'],
  ['Kitchen, Home & Daily Essentials', 'Batteries', 'Energizer Max Alkaline AAA Batteries (Pack of 4)', 'Energizer', '4 AAA Cells', 420, 520, 70, 'batteries', '2031-12-31', 'Long-lasting alkaline micro cells for AC remotes and mice.'],
  ['Kitchen, Home & Daily Essentials', 'Batteries', 'Duracell Coppertop AA Batteries (4-Pack)', 'Duracell', '4 AA Cells', 460, 570, 62, 'batteries', '2031-12-31', 'High density energy cells with Duralock 10-year power preserve.'],
  ['Kitchen, Home & Daily Essentials', 'Batteries', 'Toshiba Heavy Duty Carbon AA Cell Pack (4 Pcs)', 'Toshiba', '4 AA Cells', 160, 210, 88, 'batteries', '2029-12-31', 'Economical reliable zinc cells for wall clocks and remotes.'],
  ['Kitchen, Home & Daily Essentials', 'Batteries', 'Energizer CR2032 Lithium 3V Coin Battery (2-Pack)', 'Energizer', '2 Coin Cells', 290, 365, 50, 'batteries', '2031-12-31', '3V lithium coin cell for car key fobs and kitchen scales.'],
  ['Kitchen, Home & Daily Essentials', 'LED Bulbs', 'Philips Cool Daylight LED Bulb 12W E27 Screw', 'Philips', '12W Bulb', 380, 480, 64, 'kitchen', '2030-01-01', 'EyeComfort bright 6500K energy-saving 12W LED bulb.'],
  ['Kitchen, Home & Daily Essentials', 'LED Bulbs', 'Philips Warm White LED Bulb 12W B22 Pin', 'Philips', '12W Bulb', 380, 480, 56, 'kitchen', '2030-01-01', 'Cozy 3000K bayonet pin base LED lighting bulb.'],
  ['Kitchen, Home & Daily Essentials', 'LED Bulbs', 'Osaka High-Lumen 18W SMD LED Bulb B22', 'Osaka', '18W Bulb', 420, 530, 58, 'kitchen', '2030-01-01', 'Surge-protected super bright wide voltage Pakistani LED bulb.'],
  ['Kitchen, Home & Daily Essentials', 'LED Bulbs', 'Osaka Rechargeable Emergency 12W Inverter LED Bulb', 'Osaka', '12W AC/DC', 620, 780, 44, 'kitchen', '2030-01-01', 'Auto battery backup staying lit 4 hours during load shedding.'],
  ['Kitchen, Home & Daily Essentials', 'Matchboxes', 'Kite Safety Matchbox Family Bundle (10 Boxes)', 'Kite', '10 Boxes Pack', 65, 90, 110, 'kitchen', '2030-01-01', 'Damp-proof carbonized wooden safety matches for gas stoves.'],
  ['Kitchen, Home & Daily Essentials', 'Matchboxes', 'Olympia Long Stick Kitchen Safety Matches (10 Pcs)', 'Olympia', '10 Boxes Pack', 75, 100, 96, 'kitchen', '2030-01-01', 'Extra length splint sticks for safe tandoor & candle lighting.'],
  ['Kitchen, Home & Daily Essentials', 'Matchboxes', 'Cricket Refillable Windproof Gas Kitchen Lighter', 'Cricket', '1 Lighter', 180, 235, 62, 'kitchen', '2030-01-01', 'Long wand safety flame lighter with child-guard lock.'],
  ['Kitchen, Home & Daily Essentials', 'Candles', 'Al-Madina Smokeless White Emergency Candles (6 Pcs)', 'Al-Madina', '6 Candles Pack', 160, 210, 78, 'kitchen', '2030-01-01', 'Slow-burning dripless white paraffin utility candles.'],
  ['Kitchen, Home & Daily Essentials', 'Candles', 'Al-Madina Tea-Light Scented Soy Candles (12 Pcs)', 'Al-Madina', '12 Cups Box', 220, 285, 48, 'kitchen', '2030-01-01', 'Aluminium cup vanilla scented dining & decor tea lights.'],
  ['Kitchen, Home & Daily Essentials', 'Mosquito Repellents', 'Mortein Peaceful Nights Liquid Vaporizer Machine', 'Mortein', '1 Machine + Refill', 390, 490, 54, 'cleaner', '2029-01-01', 'Plug-in dual mode mosquito repellent heater with 45-night bottle.'],
  ['Kitchen, Home & Daily Essentials', 'Mosquito Repellents', 'Mortein Mosquito Vaporizer Liquid Refill Bottle', 'Mortein', '45 Nights Refill', 220, 275, 72, 'cleaner', '2029-01-01', 'Odorless active night protection refill compatible with standard plugs.'],
  ['Kitchen, Home & Daily Essentials', 'Mosquito Repellents', 'Mortein Smokeless Black Mosquito Coils (10 Coils)', 'Mortein', '10 Coils Box', 145, 185, 86, 'cleaner', '2029-01-01', 'Low-smoke 8-hour outdoor & courtyard mosquito repellent coils.'],
  ['Kitchen, Home & Daily Essentials', 'Mosquito Repellents', 'Mospel Natural Skin Mosquito Repellent Lotion 50ml', 'Mospel', '50ml Tube', 195, 250, 68, 'lotion', '2028-11-01', 'Non-sticky dermatologically safe lotion keeping bites away 8 hours.'],
  ['Kitchen, Home & Daily Essentials', 'Paper Napkins', 'Rose Petal Dinner Party Napkins Soft White (100)', 'Rose Petal', '100 Napkins Pack', 165, 215, 76, 'tissue', '2030-01-01', 'Embossed square 1-ply hygienic dining table serviettes.'],
  ['Kitchen, Home & Daily Essentials', 'Paper Napkins', 'Tulip Colored Party Serviette Napkins (50 Pcs)', 'Tulip', '50 Napkins Pack', 110, 145, 64, 'tissue', '2030-01-01', 'Crisp folded beverage and snack paper napkins.'],
  ['Kitchen, Home & Daily Essentials', 'Water Bottles', 'Lock&Seal BPA-Free Gym Sports Water Bottle 1L', 'Lock&Seal', '1L Bottle', 360, 460, 48, 'water', '2030-01-01', 'Leakproof Tritan flip-cap reusable drinking flask with strap.'],
  ['Kitchen, Home & Daily Essentials', 'Water Bottles', 'Al-Madina Stainless Steel Vacuum Thermos Flask 500ml', 'Al-Madina', '500ml Flask', 890, 1150, 32, 'kitchen', '2030-01-01', 'Double-wall insulated steel bottle keeping water cold 24h or chai hot 12h.'],
  ['Kitchen, Home & Daily Essentials', 'Water Bottles', 'Toyo Nasic Insulated School Water Cooler 1.5L', 'Toyo Nasic', '1.5L Cooler', 420, 540, 44, 'water', '2030-01-01', 'Foam-insulated flip spout kids water flask for summer.'],
  ['Kitchen, Home & Daily Essentials', 'Lunch Boxes', 'Lock&Seal 3-Compartment Kids School Lunch Box', 'Lock&Seal', '1 Lunch Box', 480, 610, 52, 'kitchen', '2030-01-01', 'Spill-proof divided bento box with snap latches & spoon.'],
  ['Kitchen, Home & Daily Essentials', 'Lunch Boxes', 'Al-Madina Stainless Steel Office Tiffin Carrier 2-Tier', 'Al-Madina', '2-Tier Tiffin', 790, 995, 30, 'kitchen', '2030-01-01', 'Heavy gauge hygienic stainless steel hot lunch carrier.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', 'Al-Madina Non-Slip Plastic Clothes Hangers (6-Pack)', 'Al-Madina', '6 Hangers Set', 280, 360, 54, 'kitchen', '2030-01-01', 'Reinforced heavy garment coat & shalwar kameez hangers.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', 'Al-Madina Plastic Laundry Clothespins Clips (24)', 'Al-Madina', '24 Pegs Pack', 140, 185, 72, 'kitchen', '2030-01-01', 'Rust-free spring grip laundry drying pegs.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', '3M Scotch Super Glue Gel 3g Twin Pack', '3M Scotch', '2 Tubes Pack', 165, 215, 64, 'stationery', '2028-12-01', 'Instant bonding precision nozzle adhesive for ceramics & plastics.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', '3M Scotch Magic Transparent Packing Tape 48mm', '3M Scotch', '1 Roll 50m', 190, 245, 58, 'stationery', '2030-01-01', 'High-tack strong carton sealing & household utility tape.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', 'Al-Madina Brass Heavy Security Padlock 50mm', 'Al-Madina', '1 Lock + 3 Keys', 420, 540, 36, 'kitchen', '2030-01-01', 'Hardened steel shackle solid brass gate & locker padlock.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', 'Al-Madina Cotton Kitchen Dish Cloths Towels (4)', 'Al-Madina', '4 Towels Pack', 260, 340, 58, 'tissue', '2030-01-01', 'Lint-free waffle weave absorbent roti & counter drying cloths.'],
  ['Kitchen, Home & Daily Essentials', 'Household Accessories', 'Al-Madina 4-Socket Surge Extension Power Strip 3m', 'Al-Madina', '1 Power Strip', 750, 950, 34, 'kitchen', '2030-01-01', 'Universal multi-plug extension cord with master safety switch.'],
  ['Kitchen, Home & Daily Essentials', 'Stationery & Pens', 'Dollar Pointer Fine Liner Blue Pens (10 Pcs Box)', 'Dollar', '10 Pens Box', 240, 310, 82, 'stationery', '2030-01-01', 'Smooth fast-dry micro tip writing pens for school and office.'],
  ['Kitchen, Home & Daily Essentials', 'Stationery & Pens', 'Piano Classic Crystal Ballpoint Pens (10 Pcs)', 'Piano', '10 Pens Pack', 180, 235, 90, 'stationery', '2030-01-01', 'Reliable everyday smooth blue ink ballpoint pens.'],
  ['Kitchen, Home & Daily Essentials', 'Stationery & Pencils', 'Goldfish Autocrat HB Graphite Pencils (12 Pcs)', 'Goldfish', '12 Pencils Box', 210, 270, 74, 'stationery', '2030-01-01', 'Break-resistant dark HB wooden pencils with eraser tips.'],
  ['Kitchen, Home & Daily Essentials', 'Stationery & Notebooks', 'Al-Madina A4 Spiral Ruled Campus Notebook 200 Pages', 'Al-Madina', '200 Pages Register', 260, 340, 68, 'stationery', '2030-01-01', 'Thick bright ruled paper notebook with durable twin-wire binding.'],
  ['Kitchen, Home & Daily Essentials', 'Plastic Bags', 'Al-Madina Biodegradable Grocery Carry Bags (100 Pcs)', 'Al-Madina', '100 Bags Pack', 240, 310, 94, 'kitchen', '2030-01-01', 'Strong eco-friendly vest handle shopping bags for groceries.'],
];

// Query cache so we hit APIs cleanly once per distinct query key
const queryCache = new Map();
// Buffer cache so downloaded URLs aren't fetched twice over HTTP
const downloadCache = new Map();

async function fetchJsonWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchImageBuffer(url, timeoutMs = 15000) {
  if (downloadCache.has(url)) {
    return downloadCache.get(url);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) {
      downloadCache.set(url, null);
      return null;
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/') || contentType.includes('svg')) {
      downloadCache.set(url, null);
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length < 1500) {
      downloadCache.set(url, null);
      return null;
    }
    // Validate decodable raster via sharp metadata
    const meta = await sharp(buf).metadata();
    if (!meta || !meta.width || !meta.height || meta.width < 80 || meta.height < 80) {
      downloadCache.set(url, null);
      return null;
    }
    downloadCache.set(url, buf);
    return buf;
  } catch {
    downloadCache.set(url, null);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isCleanPhotoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const low = url.toLowerCase();
  if (low.endsWith('.svg') || low.endsWith('.pdf') || low.includes('.svg/')) return false;
  if (low.includes('logo') || low.includes('icon') || low.includes('wordmark') || low.includes('flag')) return false;
  return low.startsWith('http://') || low.startsWith('https://');
}

async function searchOpenFoodFacts(query) {
  const key = `off:${query.toLowerCase()}`;
  if (queryCache.has(key)) return queryCache.get(key);
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=12&fields=product_name,brands,image_front_url`;
  const data = await fetchJsonWithTimeout(url);
  const items = [];
  if (data && Array.isArray(data.hits)) {
    for (const h of data.hits) {
      if (isCleanPhotoUrl(h.image_front_url)) {
        items.push({
          title: `${h.brands || ''} ${h.product_name || ''}`.toLowerCase(),
          url: h.image_front_url,
        });
      }
    }
  }
  queryCache.set(key, items);
  return items;
}

async function searchOpenBeautyFactsBrand(brandTag) {
  const cleanTag = slugify(brandTag);
  const key = `obf:${cleanTag}`;
  if (queryCache.has(key)) return queryCache.get(key);
  const url = `https://world.openbeautyfacts.org/api/v2/search?brands_tags=${encodeURIComponent(cleanTag)}&page_size=15&fields=product_name,brands,image_front_url`;
  const data = await fetchJsonWithTimeout(url);
  const items = [];
  if (data && Array.isArray(data.products)) {
    for (const p of data.products) {
      if (isCleanPhotoUrl(p.image_front_url)) {
        items.push({
          title: `${p.brands || ''} ${p.product_name || ''}`.toLowerCase(),
          url: p.image_front_url,
        });
      }
    }
  }
  queryCache.set(key, items);
  return items;
}

async function searchOpenProductsFactsBrand(brandTag) {
  const cleanTag = slugify(brandTag);
  const key = `opf:${cleanTag}`;
  if (queryCache.has(key)) return queryCache.get(key);
  const url = `https://world.openproductsfacts.org/api/v2/search?brands_tags=${encodeURIComponent(cleanTag)}&page_size=15&fields=product_name,brands,image_front_url`;
  const data = await fetchJsonWithTimeout(url);
  const items = [];
  if (data && Array.isArray(data.products)) {
    for (const p of data.products) {
      if (isCleanPhotoUrl(p.image_front_url)) {
        items.push({
          title: `${p.brands || ''} ${p.product_name || ''}`.toLowerCase(),
          url: p.image_front_url,
        });
      }
    }
  }
  queryCache.set(key, items);
  return items;
}

async function searchWikimedia(query) {
  const key = `wm:${query.toLowerCase()}`;
  if (queryCache.has(key)) return queryCache.get(key);
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|dimensions&iiurlwidth=450&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url);
  const items = [];
  if (data && data.query && data.query.pages) {
    for (const page of Object.values(data.query.pages)) {
      const info = page.imageinfo && page.imageinfo[0];
      const imgUrl = info && (info.thumburl || info.url);
      const mime = info && (info.mime || '').toLowerCase();
      if (
        info &&
        (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') &&
        info.width >= 180 &&
        info.height >= 150 &&
        isCleanPhotoUrl(imgUrl)
      ) {
        items.push({
          title: String(page.title || '').toLowerCase(),
          url: imgUrl,
        });
      }
    }
  }
  queryCache.set(key, items);
  return items;
}

function getBrandSearchStrategy(product) {
  const { category, subcategory, name, brand, searchGroup } = product;
  const brandClean = String(brand || '').replace(/['’]/g, '').trim();
  const isPrivateBrand = ['Al-Madina', 'Metro', 'Farm Fresh', 'Karachi Harbor', 'Indus Fishery', 'EcoServe', 'ChefSteel', 'Lock&Seal', 'Toyo Nasic', 'You Chocolate', 'Bake Time', 'Bona Papa', 'Shield', 'Canbebe', 'Osaka', 'Kite', 'Olympia', 'Diamond'].includes(brandClean);

  const brandQueries = [];
  const typeQueries = [];

  // Map specific subcategories to clean real-photo search terms
  const subClean = String(subcategory || '').replace(/[()&]/g, ' ').replace(/\s+/g, ' ').trim();

  if (category === 'Personal Care & Beauty' || (category === 'Baby Care & Kids Products' && ['Baby Lotion', 'Baby Shampoo', 'Baby Soap', 'Baby Powder', 'Baby Oil', 'Baby Creams', 'Kids Toothcare'].includes(subcategory))) {
    if (!isPrivateBrand) {
      brandQueries.push({ type: 'obf', q: brandClean });
      brandQueries.push({ type: 'wm', q: `${brandClean} ${subClean}` });
    }
    typeQueries.push({ type: 'obf', q: subClean.split(' ')[0] });
    typeQueries.push({ type: 'wm', q: `${subClean} bottle pack` });
  } else if (category === 'Household Cleaning & Supplies') {
    if (!isPrivateBrand) {
      brandQueries.push({ type: 'opf', q: brandClean });
      brandQueries.push({ type: 'wm', q: `${brandClean} ${subClean}` });
    }
    if (subcategory === 'Tissue Paper' || subcategory === 'Kitchen Towels') {
      typeQueries.push({ type: 'wm', q: 'tissue box paper towel roll' });
    } else if (subcategory === 'Washing Powder') {
      typeQueries.push({ type: 'opf', q: 'ariel' });
      typeQueries.push({ type: 'wm', q: 'laundry detergent powder pack' });
    } else if (subcategory === 'Garbage Bags') {
      typeQueries.push({ type: 'wm', q: 'plastic garbage trash bags roll' });
    } else if (subcategory === 'Sponges & Scrubbers' || subcategory === 'Cleaning Brushes') {
      typeQueries.push({ type: 'wm', q: 'kitchen scrub sponge cleaning brush' });
    } else {
      typeQueries.push({ type: 'opf', q: 'dettol' });
      typeQueries.push({ type: 'wm', q: `${subClean} cleaner bottle` });
    }
  } else if (category === 'Kitchen, Home & Daily Essentials') {
    if (['Energizer', 'Duracell', 'Toshiba'].includes(brandClean)) {
      brandQueries.push({ type: 'wm', q: `${brandClean} AA batteries pack` });
    } else if (brandClean === 'Philips') {
      brandQueries.push({ type: 'wm', q: 'LED light bulb E27' });
    } else if (brandClean === '3M Scotch') {
      brandQueries.push({ type: 'wm', q: 'Scotch adhesive tape super glue' });
    } else if (brandClean === 'Ziploc') {
      brandQueries.push({ type: 'wm', q: 'Ziploc storage bag' });
    }
    const mapKt = {
      'Disposable Plates': 'disposable paper plates stack',
      'Disposable Cups': 'disposable coffee paper plastic cup',
      'Plastic Containers': 'plastic food storage container',
      'Aluminium Foil': 'aluminum foil roll kitchen',
      'Cling Film': 'plastic wrap cling film roll',
      'Kitchen Utensils': 'kitchen spatula knife utensil stainless',
      'Storage Boxes': 'plastic storage bin box',
      'Batteries': 'alkaline AA batteries',
      'LED Bulbs': 'LED bulb lamp',
      'Matchboxes': 'safety matchbox',
      'Candles': 'white paraffin candles',
      'Mosquito Repellents': 'mosquito coil spray',
      'Paper Napkins': 'paper napkins folded',
      'Water Bottles': 'reusable water bottle flask',
      'Lunch Boxes': 'bento lunch box tiffin',
      'Household Accessories': 'clothes hangers padlock extension cord',
      'Stationery & Pens': 'ballpoint pen blue pack',
      'Stationery & Pencils': 'wooden graphite pencils',
      'Stationery & Notebooks': 'spiral notebook paper',
      'Plastic Bags': 'grocery shopping plastic bag',
    };
    typeQueries.push({ type: 'wm', q: mapKt[subcategory] || subClean });
  } else if (category === 'Baby Care & Kids Products') {
    if (['Nestle', 'Gerber'].includes(brandClean)) {
      brandQueries.push({ type: 'off', q: `${brandClean} ${name.split(' ').slice(1, 3).join(' ')}` });
    }
    if (!isPrivateBrand) {
      brandQueries.push({ type: 'wm', q: `${brandClean} ${subClean}` });
    }
    const mapBaby = {
      'Baby Diapers': 'Pampers Huggies baby diapers pack',
      'Baby Wipes': 'baby wet wipes pack',
      'Baby Food': 'infant formula baby cereal pack',
      'Feeding Bottles': 'baby feeding bottle nipple',
      'Baby Tissues': 'facial tissue pack',
      'Baby Care Essentials': 'baby pacifier nail clipper comb',
    };
    typeQueries.push({ type: 'wm', q: mapBaby[subcategory] || subClean });
  } else {
    // Food, Beverages, Snacks, Dairy, Frozen, Chocolates
    const firstWords = name
      .replace(/\([^)]*\)/g, '')
      .replace(/\b\d+(?:\.\d+)?\s*(?:kg|g|ml|l|pcs|pc|pack|litre|sqft)\b/gi, '')
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join(' ');

    if (!isPrivateBrand) {
      brandQueries.push({ type: 'off', q: firstWords });
      if (firstWords.toLowerCase() !== brandClean.toLowerCase()) {
        brandQueries.push({ type: 'off', q: brandClean });
      }
      brandQueries.push({ type: 'wm', q: `${brandClean} ${subClean}` });
    }

    const mapFood = {
      'Basmati Rice': 'basmati rice bag',
      'Rice Varieties': 'white rice pack',
      'Wheat Flour (Atta)': 'wheat flour bag',
      'Flour & Maida': 'wheat flour pack',
      'Gram Flour (Besan)': 'gram flour chickpea besan',
      'Corn Flour & Suji': 'corn flour box',
      'Sugar': 'white sugar pack',
      'Salt': 'table salt pink salt',
      'Cooking Oil': 'cooking oil bottle',
      'Ghee': 'cooking ghee butter',
      'Daal & Lentils': 'red lentils split chickpeas',
      'Pulses & Beans': 'chickpeas kidney beans',
      'Pasta & Noodles': 'spaghetti macaroni instant noodles',
      'Vermicelli': 'vermicelli noodles pack',
      'Spices & Essentials': 'shan masala spice box',
      'Sauces & Condiments': 'tomato ketchup mayonnaise',
      'Pickles & Achar': 'mango pickle jar',
      'Jams & Spreads': 'fruit jam glass jar',
      'Honey': 'honey glass jar',
      'Mineral Water': 'nestle pure life water bottle',
      'Mango Juice': 'mango juice carton',
      'Apple Juice': 'apple juice carton',
      'Orange Juice': 'orange juice bottle',
      'Fruit Juices': 'fruit juice drink carton',
      'Flavoured Milk': 'chocolate milk bottle carton',
      'Iced Tea': 'lipton iced tea bottle',
      'Herbal & Tea': 'black tea leaves nescafe coffee',
      'Fresh Bread': 'sliced white bread loaf',
      'Brown Bread': 'whole wheat brown bread loaf',
      'Burger Buns': 'sesame burger buns',
      'Rusks': 'rusk biscuits toast',
      'Cake Slices': 'pound cake slice',
      'Cupcakes': 'chocolate cupcake',
      'Fresh Bakery': 'croissant pita flatbread',
      'Dairy Desserts': 'custard pudding dessert',
      'Farm Eggs': 'chicken eggs carton',
      'Frozen Nuggets': 'chicken nuggets',
      'Chicken Fries': 'chicken tenders fried strips',
      'Frozen Parathas': 'frozen paratha flatbread',
      'Frozen Samosas': 'samosa fried pastry',
      'Frozen Kebabs': 'seekh kabab shami kebab',
      'Frozen Pizza': 'frozen pizza',
      'Frozen Vegetables': 'frozen peas sweet corn',
      'Frozen Chicken': 'raw chicken breast drumsticks',
      'Frozen Fish': 'frozen fish fillets prawns',
      'French Fries': 'french fries',
      'Ice Cream': 'cornetto magnum ice cream tub',
      'Frozen Desserts': 'ice cream popsicle bar',
      'Ready-to-Cook Snacks': 'spring rolls burger patty',
    };
    const fallbackFoodQ = mapFood[subcategory] || `${subClean}`;
    typeQueries.push({ type: 'off', q: fallbackFoodQ });
    typeQueries.push({ type: 'wm', q: fallbackFoodQ });
  }

  return { brandQueries, typeQueries, fallbackKey: searchGroup || 'default' };
}

async function runQuerySpec(spec) {
  if (spec.type === 'off') return searchOpenFoodFacts(spec.q);
  if (spec.type === 'obf') return searchOpenBeautyFactsBrand(spec.q);
  if (spec.type === 'opf') return searchOpenProductsFactsBrand(spec.q);
  if (spec.type === 'wm') return searchWikimedia(spec.q);
  return [];
}

function scoreCandidate(candidateTitle, product) {
  const title = candidateTitle || '';
  const tokens = `${product.brand} ${product.name}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['pack', 'with', 'bottle', 'pouch', 'box', 'family', 'size'].includes(w));

  let score = 0;
  const brandLow = String(product.brand || '').toLowerCase();
  if (brandLow && title.includes(brandLow)) {
    score += 10;
  }
  for (const tok of tokens) {
    if (title.includes(tok)) score += 3;
  }
  return score;
}

async function pickRealPhotoBuffer(product, urlUsageCount) {
  const { brandQueries, typeQueries, fallbackKey } = getBrandSearchStrategy(product);

  const tryCandidateList = async (candidates, requireBrandWord) => {
    if (!candidates || candidates.length === 0) return null;
    const brandLow = String(product.brand || '').toLowerCase().replace(/['’]/g, '');
    const scored = candidates
      .map((c) => ({
        ...c,
        score: scoreCandidate(c.title, product),
        uses: urlUsageCount.get(c.url) || 0,
      }))
      .filter((c) => {
        if (!requireBrandWord) return true;
        const cleanTitle = c.title.replace(/['’]/g, '');
        return brandLow.length >= 3 && (cleanTitle.includes(brandLow) || c.score >= 10);
      })
      .sort((a, b) => {
        // Prefer unused or least-used URLs first, then highest text score
        if (a.uses !== b.uses) return a.uses - b.uses;
        return b.score - a.score;
      });

    for (const c of scored.slice(0, 6)) {
      const buf = await fetchImageBuffer(c.url);
      if (buf) {
        urlUsageCount.set(c.url, (urlUsageCount.get(c.url) || 0) + 1);
        return buf;
      }
    }
    return null;
  };

  // Tier 1: Exact brand-matched product photo
  for (const spec of brandQueries) {
    const candidates = await runQuerySpec(spec);
    const buf = await tryCandidateList(candidates, true);
    if (buf) return { buf, source: `brand:${spec.type}` };
  }

  // Tier 2: Category/product-type authentic product photo
  for (const spec of typeQueries) {
    const candidates = await runQuerySpec(spec);
    const buf = await tryCandidateList(candidates, false);
    if (buf) return { buf, source: `type:${spec.type}` };
  }

  // Tier 3: Real photographic Unsplash fallback (downloaded locally)
  const unsplashUrl = UNSPLASH_FALLBACKS[fallbackKey] || UNSPLASH_FALLBACKS.default;
  const fallbackBuf = await fetchImageBuffer(unsplashUrl);
  if (fallbackBuf) {
    return { buf: fallbackBuf, source: 'unsplash-local' };
  }

  const defBuf = await fetchImageBuffer(UNSPLASH_FALLBACKS.default);
  return { buf: defBuf, source: 'default-local' };
}

async function saveProductPhotoWebp(buf, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(buf)
    .rotate()
    .resize(360, 360, {
      fit: 'contain',
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    })
    .webp({ quality: 84 })
    .toFile(outPath);
}

async function saveCategoryPhotoWebp(buf, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(buf)
    .rotate()
    .resize(480, 300, {
      fit: 'cover',
      position: 'attention',
    })
    .webp({ quality: 84 })
    .toFile(outPath);
}

async function buildCategoryThumbnails(publicCategoriesRoot) {
  fs.mkdirSync(publicCategoriesRoot, { recursive: true });
  for (const cat of CATEGORIES_META) {
    const outPath = path.join(publicCategoriesRoot, `${cat.folder}.webp`);
    let buf = await fetchImageBuffer(cat.fallbackUnsplash);
    if (!buf) {
      for (const q of cat.queries) {
        const res = await searchOpenFoodFacts(q);
        if (res[0]) {
          buf = await fetchImageBuffer(res[0].url);
          if (buf) break;
        }
      }
    }
    if (buf) {
      await saveCategoryPhotoWebp(buf, outPath);
      console.log(`Category thumbnail saved: /assets/categories/${cat.folder}.webp`);
    }
  }
}

async function run() {
  const publicProductsRoot = path.resolve(__dirname, '../public/assets/products');
  const publicCategoriesRoot = path.resolve(__dirname, '../public/assets/categories');
  fs.mkdirSync(path.join(publicProductsRoot, 'uploads'), { recursive: true });

  // 1. Default photographic fallback image
  const defaultBuf = await fetchImageBuffer(UNSPLASH_FALLBACKS.default);
  if (!defaultBuf) {
    throw new Error('Could not fetch default photographic fallback image');
  }
  await saveProductPhotoWebp(defaultBuf, path.join(publicProductsRoot, 'default-product.webp'));
  console.log('Saved /assets/products/default-product.webp');

  // 2. Category thumbnails
  await buildCategoryThumbnails(publicCategoriesRoot);

  // 3. Build product list metadata
  const counts = {};
  const products = [];
  let counter = 1001;

  function getStockAndStatus(idx, baseQty) {
    let qty = Number(baseQty) || 40;
    if (idx % 47 === 0) qty = 0;
    else if (idx % 19 === 0) qty = 8;
    const availabilityStatus = qty <= 0 ? 'Out of Stock' : qty <= 15 ? 'Low Stock' : 'In Stock';
    return { qty, availabilityStatus };
  }

  for (let i = 0; i < RAW_PRODUCTS.length; i++) {
    const [category, subcategory, name, brand, unit, purchasePrice, sellingPrice, rawQty, searchGroup, expiryDate, description] = RAW_PRODUCTS[i];
    const folder = CATEGORY_FOLDERS[category];
    if (!folder) throw new Error(`Unknown category "${category}"`);

    const id = `PRD-${counter}`;
    const barcode = `896400${String(counter).padStart(6, '0')}`;
    const slug = `${slugify(name)}-${counter}`;
    const relPath = `/assets/products/${folder}/${slug}.webp`;
    const absPath = path.join(publicProductsRoot, folder, `${slug}.webp`);
    const { qty, availabilityStatus } = getStockAndStatus(i, rawQty);

    products.push({
      id,
      name,
      brand,
      category,
      subcategory,
      description,
      purchasePrice: Number(purchasePrice),
      sellingPrice: Number(sellingPrice),
      quantity: qty,
      unit,
      barcode,
      image: relPath,
      defaultImage: relPath,
      minStockLevel: 15,
      expiryDate: expiryDate || '2028-06-30',
      availabilityStatus,
      searchGroup,
      _absPath: absPath,
    });

    counts[category] = (counts[category] || 0) + 1;
    counter++;
  }

  // 4. Download & normalize real photos across products with controlled concurrency
  const urlUsageCount = new Map();
  const sourceStats = {};
  const CONCURRENCY = 6;

  for (let i = 0; i < products.length; i += CONCURRENCY) {
    const batch = products.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (p) => {
        const { buf, source } = await pickRealPhotoBuffer(p, urlUsageCount);
        sourceStats[source] = (sourceStats[source] || 0) + 1;
        await saveProductPhotoWebp(buf || defaultBuf, p._absPath);
      })
    );
    if ((i + CONCURRENCY) % 60 === 0 || i + CONCURRENCY >= products.length) {
      console.log(`Processed ${Math.min(i + CONCURRENCY, products.length)}/${products.length} real product photographs...`);
    }
  }

  const exportList = products.map(({ searchGroup, _absPath, ...rest }) => rest);

  const fileBanner = `/**
 * Al-Madina Supermarket & Cash & Carry - Complete Offline Product Catalog
 * Exact 10 Categories = ${exportList.length} Items with Local Real Product Photographs
 * Server-hosted WebP Photo Paths (/assets/products/<category>/<slug>.webp)
 */

window.SMS_PAKISTANI_500_PRODUCTS = ${JSON.stringify(exportList, null, 2)};
`;

  const outJsPath = path.resolve(__dirname, '../js/products-data.js');
  fs.writeFileSync(outJsPath, fileBanner, 'utf8');

  console.log(`\nCatalog Complete: ${exportList.length} products across ${Object.keys(counts).length} categories.`);
  console.log('Category Breakdown:');
  for (const [cat, cnt] of Object.entries(counts)) {
    console.log(`  - ${cat}: ${cnt}`);
  }
  console.log('Photo Source Breakdown:', sourceStats);
}

run().catch((err) => {
  console.error('Catalog build failed:', err);
  process.exit(1);
});
