import { Prisma, PrismaClient, StockStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { fromFils, splitByPercent, toFils } from '../src/pricing';
import '../src/env';

const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "WishlistItem",
      "Notification",
      "OrderInstallment",
      "OrderItem",
      "Order",
      "QuotationItem",
      "Quotation",
      "RfqItem",
      "Rfq",
      "CartItem",
      "Cart",
      "Address",
      "PriceTier",
      "Product",
      "Category",
      "PaymentTermsLine",
      "PaymentTermsTemplate",
      "RefreshToken",
      "ContactMessage",
      "Banner",
      "SiteSettings",
      "User",
      "Company",
      "Factory"
    RESTART IDENTITY CASCADE
  `);

  const passwordHash = await bcrypt.hash('Packup123!', 10);

  await prisma.siteSettings.create({
    data: {
      id: 'default',
      primaryColor: '#F15A24',
      inkColor: '#161616',
      paperColor: '#F4F0E8',
      bankName: 'Qatar National Bank',
      accountName: 'PackUp W.L.L.',
      iban: 'QA58 QNBA 0000 0000 0000 1234 5678 9',
    },
  });

  await prisma.banner.create({
    data: {
      title: 'Verified factories across Qatar. Every price is in QAR.',
      titleAr: 'مصانع موثّقة في قطر. كل الأسعار بالريال القطري.',
      href: '/packaging',
      sortOrder: 0,
    },
  });

  const payInFull = await prisma.paymentTermsTemplate.create({
    data: {
      name: 'Pay in full on order',
      deferred: false,
      isDefault: true,
      lines: { create: [{ label: 'On order', percentage: 100, trigger: 'ON_ORDER', gate: 'NONE', sortOrder: 0 }] },
    },
  });

  const half = await prisma.paymentTermsTemplate.create({
    data: {
      name: 'Half and half',
      deferred: true,
      lines: {
        create: [
          { label: 'To start production', percentage: 50, trigger: 'ON_ORDER', gate: 'PRODUCTION', sortOrder: 0 },
          { label: 'Before dispatch', percentage: 50, trigger: 'ON_DELIVERY', gate: 'DISPATCH', sortOrder: 1 },
        ],
      },
    },
  });

  await prisma.paymentTermsTemplate.create({
    data: {
      name: 'Net 30 after delivery',
      deferred: true,
      lines: {
        create: [{ label: '30 days after delivery', percentage: 100, trigger: 'DAYS_AFTER_DELIVERY', days: 30, gate: 'NONE', sortOrder: 0 }],
      },
    },
  });

  const gulf = await prisma.factory.create({
    data: {
      slug: 'gulf-carton-works',
      name: 'Gulf Carton Works',
      nameAr: 'أعمال الخليج للكرتون',
      description: 'Doha factory for printed corrugated boxes, pizza packaging and mailers. Verified on PackUp.',
      descriptionAr: 'مصنع في الدوحة للعلب المطبوعة وعلب البيتزا وأظرف الشحن. موثّق على باك أب.',
      city: 'Doha',
      verified: true,
      capabilities: 'Flexo print, corrugated, die-cut, food contact',
      certifications: 'ISO 9001, food-contact declaration',
      leadTimeDays: 5,
      acceptsDirectPurchase: true,
      acceptsDeferredPayment: true,
      maxDeferredExposure: new Prisma.Decimal(50000),
    },
  });

  const desert = await prisma.factory.create({
    data: {
      slug: 'desert-pack',
      name: 'Desert Pack',
      nameAr: 'ديزرت باك',
      description: 'Al Rayyan converter for bags, cups and takeaway. Direct purchase only — deferred terms are not accepted.',
      descriptionAr: 'مصنع في الريان للأكياس والأكواب وعلب السفري. الشراء المباشر فقط.',
      city: 'Al Rayyan',
      verified: true,
      capabilities: 'Paper bags, double-wall cups, clamshells',
      certifications: 'Food contact',
      leadTimeDays: 7,
      acceptsDirectPurchase: true,
      acceptsDeferredPayment: false,
      maxDeferredExposure: new Prisma.Decimal(0),
    },
  });

  const lusail = await prisma.company.create({
    data: {
      name: 'Lusail Hospitality',
      city: 'Lusail',
      tradeLicence: 'QL-20481',
      taxId: '50029831',
      creditLimit: new Prisma.Decimal(100000),
      paymentTermsTemplateId: half.id,
    },
  });

  const cornice = await prisma.company.create({
    data: {
      name: 'Corniche Cafe',
      city: 'Doha',
      creditLimit: new Prisma.Decimal(5000),
      paymentTermsTemplateId: payInFull.id,
    },
  });

  const buyer = await prisma.user.create({
    data: { email: 'buyer@packup.qa', name: 'Noor Al-Thani', phone: '+974 5555 0142', passwordHash, role: 'BUYER', companyId: lusail.id, onboardingCompleted: true },
  });
  await prisma.user.create({
    data: { email: 'overdue@packup.qa', name: 'Hassan Mansour', phone: '+974 5555 0190', passwordHash, role: 'BUYER', companyId: cornice.id, onboardingCompleted: true },
  });
  await prisma.user.create({
    data: { email: 'factory@packup.qa', name: 'Mariam Saleh', phone: '+974 4444 2201', passwordHash, role: 'FACTORY', factoryId: gulf.id, onboardingCompleted: true },
  });
  await prisma.user.create({
    data: { email: 'desert@packup.qa', name: 'Faisal Rahman', phone: '+974 4444 2288', passwordHash, role: 'FACTORY', factoryId: desert.id, onboardingCompleted: true },
  });
  await prisma.user.create({
    data: { email: 'admin@packup.qa', name: 'PackUp Admin', passwordHash, role: 'ADMIN', onboardingCompleted: true },
  });

  await prisma.address.create({
    data: {
      companyId: lusail.id,
      label: 'Main kitchen',
      line1: 'Building 14, Lusail Boulevard',
      area: 'Lusail',
      city: 'Doha',
      phone: '+974 5555 0142',
      isDefault: true,
    },
  });
  const corniceAddress = await prisma.address.create({
    data: {
      companyId: cornice.id,
      label: 'Corniche branch',
      line1: 'Shop 3, Corniche Street',
      area: 'Al Dafna',
      city: 'Doha',
      phone: '+974 5555 0190',
      isDefault: true,
    },
  });

  const categories = {
    pizza: await prisma.category.create({
      data: { slug: 'pizza-boxes', name: 'Pizza boxes', nameAr: 'علب البيتزا', description: 'Corrugated boxes sized for service and delivery.', imageUrl: '/images/pizza.svg', sortOrder: 1 },
    }),
    takeaway: await prisma.category.create({
      data: { slug: 'takeaway-containers', name: 'Takeaway containers', nameAr: 'علب السفري', description: 'Clamshells, bowls and lids for hot and cold food.', imageUrl: '/images/takeaway.svg', sortOrder: 2 },
    }),
    bags: await prisma.category.create({
      data: { slug: 'bags-cups', name: 'Bags & cups', nameAr: 'أكياس وأكواب', description: 'Carrier bags and double-wall hot cups.', imageUrl: '/images/bags.svg', sortOrder: 3 },
    }),
    mailers: await prisma.category.create({
      data: { slug: 'mailer-boxes', name: 'Mailer boxes', nameAr: 'علب الشحن', description: 'E-commerce and pharmacy mailers.', imageUrl: '/images/mailer.svg', sortOrder: 4 },
    }),
    napkins: await prisma.category.create({
      data: { slug: 'napkins', name: 'Napkins', nameAr: 'مناديل', description: 'Dispenser napkins and liners.', imageUrl: '/images/napkin.svg', sortOrder: 5 },
    }),
  };

  async function product(data: {
    slug: string;
    name: string;
    nameAr: string;
    description: string;
    descriptionAr: string;
    categoryId: string;
    factoryId: string;
    moq: number;
    price: string | null;
    threshold: number | null;
    lead: number;
    material: string;
    dimensions?: string;
    colour?: string;
    industry: string;
    stock?: StockStatus;
    featured?: boolean;
    image: string;
    tiers?: Array<{ minQty: number; price: string }>;
  }) {
    return prisma.product.create({
      data: {
        slug: data.slug,
        name: data.name,
        nameAr: data.nameAr,
        description: data.description,
        descriptionAr: data.descriptionAr,
        imageUrl: data.image,
        images: [data.image],
        material: data.material,
        dimensions: data.dimensions,
        colour: data.colour,
        industry: data.industry,
        categoryId: data.categoryId,
        factoryId: data.factoryId,
        moq: data.moq,
        price: data.price ? new Prisma.Decimal(data.price) : null,
        directPurchaseThreshold: data.threshold,
        leadTimeDays: data.lead,
        stockStatus: data.stock || 'available',
        featured: Boolean(data.featured),
        priceTiers: data.tiers ? { create: data.tiers.map((tier) => ({ minQty: tier.minQty, price: new Prisma.Decimal(tier.price) })) } : undefined,
      },
    });
  }

  const pizza12 = await product({
    slug: 'pizza-box-12',
    name: '12 inch pizza box',
    nameAr: 'علبة بيتزا 12 إنش',
    description: 'B-flute corrugated box with a locked lid. The navy arc print shown in the gallery is the standard PackUp stock print; your artwork replaces it from 1,000 units.',
    descriptionAr: 'علبة كرتون مزدوج بغطاء مقفل. الطباعة القياسية تظهر في المعرض، ويمكن استبدالها بتصميمك من 1000 حبة.',
    categoryId: categories.pizza.id,
    factoryId: gulf.id,
    moq: 100,
    price: '1.85',
    threshold: 5000,
    lead: 5,
    material: 'Corrugated board',
    dimensions: '320 × 320 × 40 mm',
    colour: 'Orange / navy',
    industry: 'food-service',
    featured: true,
    image: '/images/pizza.svg',
    tiers: [
      { minQty: 500, price: '1.70' },
      { minQty: 2000, price: '1.45' },
    ],
  });

  await product({
    slug: 'pizza-box-10',
    name: '10 inch pizza box',
    nameAr: 'علبة بيتزا 10 إنش',
    description: 'Smaller service box for personal pizzas and flatbreads. Same board and print options as the 12 inch.',
    descriptionAr: 'علبة أصغر للبيتزا الشخصية والخبز. نفس الخامة وخيارات الطباعة.',
    categoryId: categories.pizza.id,
    factoryId: gulf.id,
    moq: 100,
    price: '1.55',
    threshold: 5000,
    lead: 5,
    material: 'Corrugated board',
    dimensions: '270 × 270 × 40 mm',
    colour: 'Orange / navy',
    industry: 'food-service',
    featured: true,
    image: '/images/pizza.svg',
  });

  await product({
    slug: 'kraft-clamshell',
    name: 'Kraft clamshell',
    nameAr: 'علبة كرافت بمفصل',
    description: 'Hinged fibre clamshell for burgers and rice bowls. Grease-resistant lining, stackable when closed.',
    descriptionAr: 'علبة ألياف بمفصل للبرغر وأطباق الأرز. بطانة مقاومة للدهون وقابلة للرص.',
    categoryId: categories.takeaway.id,
    factoryId: desert.id,
    moq: 200,
    price: '0.95',
    threshold: 10000,
    lead: 6,
    material: 'Kraft fibre',
    dimensions: '190 × 140 × 75 mm',
    colour: 'Natural kraft',
    industry: 'food-service',
    featured: true,
    image: '/images/takeaway.svg',
    tiers: [{ minQty: 2000, price: '0.78' }],
  });

  await product({
    slug: 'salad-bowl-750',
    name: 'Salad bowl 750ml',
    nameAr: 'وعاء سلطة 750 مل',
    description: 'Round fibre bowl with a clear PET lid option. Suitable for cold salads and desserts.',
    descriptionAr: 'وعاء دائري من الألياف مع غطاء شفاف اختياري. مناسب للسلطات والحلويات.',
    categoryId: categories.takeaway.id,
    factoryId: desert.id,
    moq: 300,
    price: '0.72',
    threshold: 8000,
    lead: 8,
    material: 'Bagasse fibre',
    dimensions: '150 mm diameter',
    colour: 'Natural',
    industry: 'food-service',
    image: '/images/takeaway.svg',
  });

  await product({
    slug: 'kraft-carrier-bag',
    name: 'Kraft carrier bag',
    nameAr: 'كيس كرافت للحمل',
    description: 'Twisted-handle shopping bag. Flat-packed. Your logo prints in one colour from the MOQ.',
    descriptionAr: 'كيس تسوق بمقبض مجدول. يطوى مسطحاً. شعارك يطبع بلون واحد من الحد الأدنى.',
    categoryId: categories.bags.id,
    factoryId: desert.id,
    moq: 250,
    price: '1.10',
    threshold: 5000,
    lead: 7,
    material: 'Kraft paper',
    dimensions: '260 × 320 × 120 mm',
    colour: 'Kraft',
    industry: 'retail',
    featured: true,
    image: '/images/bags.svg',
  });

  await product({
    slug: 'double-wall-cup-12',
    name: 'Double wall cup 12oz',
    nameAr: 'كوب مزدوج 12 أونصة',
    description: 'Double-wall hot cup that does not need a sleeve. Matching lids are quoted with the cup.',
    descriptionAr: 'كوب ساخن بجدار مزدوج لا يحتاج غلافاً. الأغطية تُسعّر مع الكوب.',
    categoryId: categories.bags.id,
    factoryId: desert.id,
    moq: 500,
    price: '0.48',
    threshold: 20000,
    lead: 9,
    material: 'Paperboard',
    dimensions: '12 oz',
    colour: 'Orange',
    industry: 'food-service',
    featured: true,
    image: '/images/bags.svg',
    tiers: [{ minQty: 5000, price: '0.39' }],
  });

  await product({
    slug: 'custom-mailer',
    name: 'Custom printed mailer',
    nameAr: 'ظرف شحن مطبوع',
    description: 'Full-bleed e-commerce mailer. Artwork, board grade and insert are priced per job — there is no list price.',
    descriptionAr: 'ظرف تجارة إلكترونية بطباعة كاملة. التسعير حسب العمل ولا يوجد سعر قائمة.',
    categoryId: categories.mailers.id,
    factoryId: gulf.id,
    moq: 500,
    price: null,
    threshold: null,
    lead: 12,
    material: 'Corrugated board',
    dimensions: '250 × 180 × 80 mm',
    colour: 'Custom',
    industry: 'retail',
    image: '/images/mailer.svg',
  });

  await product({
    slug: 'pharmacy-mailer',
    name: 'Pharmacy mailer',
    nameAr: 'ظرف صيدلية',
    description: 'Plain white pharmacy shipper with a tamper strip. A list price is shown, but every quantity is quoted because the direct-purchase limit is not set.',
    descriptionAr: 'علبة صيدلية بيضاء مع شريط إغلاق. السعر استرشادي وكل الكميات عبر عرض سعر.',
    categoryId: categories.mailers.id,
    factoryId: gulf.id,
    moq: 200,
    price: '2.40',
    threshold: null,
    lead: 10,
    material: 'Corrugated board',
    dimensions: '220 × 150 × 60 mm',
    colour: 'White',
    industry: 'pharma',
    image: '/images/mailer.svg',
  });

  await product({
    slug: 'dispenser-napkin',
    name: 'Dispenser napkin',
    nameAr: 'منديل موزع',
    description: '1-ply napkin for counter dispensers. Limited stock until the next mill run.',
    descriptionAr: 'منديل طبقة واحدة لموزعات الكاونتر. الكمية محدودة حتى التشغيل التالي.',
    categoryId: categories.napkins.id,
    factoryId: desert.id,
    moq: 1000,
    price: '0.08',
    threshold: 100000,
    lead: 4,
    material: 'Tissue',
    dimensions: '230 × 230 mm',
    colour: 'White',
    industry: 'food-service',
    stock: 'limited',
    image: '/images/napkin.svg',
  });

  await product({
    slug: 'greaseproof-liner',
    name: 'Greaseproof liner',
    nameAr: 'ورق مقاوم للدهون',
    description: 'Sheet liner for baskets and trays. Currently out of stock at the mill.',
    descriptionAr: 'ورق تبطين للسلال والصواني. غير متوفر حالياً.',
    categoryId: categories.napkins.id,
    factoryId: desert.id,
    moq: 500,
    price: '0.35',
    threshold: 20000,
    lead: 11,
    material: 'Greaseproof paper',
    dimensions: '300 × 300 mm',
    colour: 'Natural',
    industry: 'food-service',
    stock: 'out_of_stock',
    image: '/images/napkin.svg',
  });

  const more: Array<Parameters<typeof product>[0]> = [
    { slug: 'pizza-box-14', name: '14 inch pizza box', nameAr: 'علبة بيتزا 14 إنش', description: 'Large service box for sharing pizzas. Same locked lid and print options as the 12 inch.', descriptionAr: 'علبة كبيرة للبيتزا المشاركة. نفس الغطاء المقفل وخيارات الطباعة.', categoryId: categories.pizza.id, factoryId: gulf.id, moq: 100, price: '2.15', threshold: 5000, lead: 5, material: 'Corrugated board', dimensions: '370 × 370 × 45 mm', colour: 'Orange / navy', industry: 'food-service', featured: true, image: '/images/pizza.svg' },
    { slug: 'pizza-slice-box', name: 'Pizza slice box', nameAr: 'علبة شريحة بيتزا', description: 'Triangular slice box for counters and delivery of single slices.', descriptionAr: 'علبة مثلثة للشريحة الواحدة، للكاونتر والتوصيل.', categoryId: categories.pizza.id, factoryId: gulf.id, moq: 200, price: '0.65', threshold: 8000, lead: 5, material: 'Corrugated board', dimensions: '180 × 180 × 40 mm', colour: 'Orange', industry: 'food-service', image: '/images/pizza.svg' },
    { slug: 'cake-box-10', name: 'Cake box 10 inch', nameAr: 'علبة كيك 10 إنش', description: 'Tall cake box with a lock corner. Window is optional and quoted with the artwork.', descriptionAr: 'علبة كيك عالية بزاوية قفل. النافذة اختيارية وتُسعّر مع التصميم.', categoryId: categories.pizza.id, factoryId: gulf.id, moq: 50, price: '3.40', threshold: 2000, lead: 7, material: 'Corrugated board', dimensions: '260 × 260 × 120 mm', colour: 'White', industry: 'food-service', featured: true, image: '/images/pizza.svg' },
    { slug: 'burger-box', name: 'Burger box', nameAr: 'علبة برغر', description: 'Compact clamshell for burgers. Vented lid, grease-resistant board.', descriptionAr: 'علبة مدمجة للبرغر. غطاء بفتحات تهوية وكرتون مقاوم للدهون.', categoryId: categories.takeaway.id, factoryId: desert.id, moq: 300, price: '0.62', threshold: 10000, lead: 6, material: 'Kraft board', dimensions: '120 × 120 × 80 mm', colour: 'Natural kraft', industry: 'food-service', image: '/images/takeaway.svg' },
    { slug: 'noodle-box-750', name: 'Noodle box 750ml', nameAr: 'علبة نودلز 750 مل', description: 'Folded paperboard box for noodles and rice. Wire handle included.', descriptionAr: 'علبة كرتون قابلة للطي للنودلز والأرز. مع مقبض سلك.', categoryId: categories.takeaway.id, factoryId: desert.id, moq: 400, price: '0.55', threshold: 8000, lead: 8, material: 'Paperboard', dimensions: '750 ml', colour: 'Kraft', industry: 'food-service', image: '/images/takeaway.svg' },
    { slug: 'soup-cup-12', name: 'Soup cup 12oz', nameAr: 'كوب شوربة 12 أونصة', description: 'Paper soup cup with a sip lid. Hot fill up to 90°C.', descriptionAr: 'كوب ورقي للشوربة مع غطاء. يتحمل التعبئة الساخنة حتى 90 درجة.', categoryId: categories.takeaway.id, factoryId: desert.id, moq: 500, price: '0.42', threshold: 10000, lead: 8, material: 'Paperboard', dimensions: '12 oz', colour: 'White', industry: 'food-service', image: '/images/takeaway.svg' },
    { slug: 'sushi-tray', name: 'Sushi tray', nameAr: 'صينية سوشي', description: 'Printed sushi tray and lid. Sized and priced per artwork, so there is no list price.', descriptionAr: 'صينية سوشي مطبوعة مع غطاء. المقاس والسعر حسب التصميم.', categoryId: categories.takeaway.id, factoryId: gulf.id, moq: 500, price: null, threshold: null, lead: 12, material: 'Paperboard', dimensions: 'Custom', colour: 'Custom', industry: 'food-service', image: '/images/takeaway.svg' },
    { slug: 'flat-bag-small', name: 'Small flat bag', nameAr: 'كيس مسطح صغير', description: 'SOS grocery bag for pastries and small retail. One-colour logo from the MOQ.', descriptionAr: 'كيس بقالة صغير للمعجنات والتجزئة. شعار بلون واحد من الحد الأدنى.', categoryId: categories.bags.id, factoryId: desert.id, moq: 250, price: '0.75', threshold: 5000, lead: 7, material: 'Kraft paper', dimensions: '180 × 260 × 80 mm', colour: 'Kraft', industry: 'retail', image: '/images/bags.svg' },
    { slug: 'bakery-window-bag', name: 'Bakery window bag', nameAr: 'كيس مخبز بنافذة', description: 'Kraft bag with a PLA window so the product stays visible on the counter.', descriptionAr: 'كيس كرافت بنافذة شفافة ليبقى المنتج ظاهراً على الكاونتر.', categoryId: categories.bags.id, factoryId: desert.id, moq: 250, price: '0.88', threshold: 4000, lead: 9, material: 'Kraft paper', dimensions: '140 × 280 mm', colour: 'Kraft', industry: 'retail', featured: true, image: '/images/bags.svg' },
    { slug: 'cup-8oz', name: 'Hot cup 8oz', nameAr: 'كوب ساخن 8 أونصة', description: 'Single-wall espresso and tea cup. Sleeves are a separate line.', descriptionAr: 'كوب جدار واحد للإسبريسو والشاي. الأغلفة بند منفصل.', categoryId: categories.bags.id, factoryId: desert.id, moq: 500, price: '0.36', threshold: 20000, lead: 9, material: 'Paperboard', dimensions: '8 oz', colour: 'White', industry: 'food-service', image: '/images/bags.svg' },
    { slug: 'lid-12oz', name: 'Lid for 12oz cup', nameAr: 'غطاء كوب 12 أونصة', description: 'Sip lid that fits the 12oz double-wall cup. Sold in sleeves of 50.', descriptionAr: 'غطاء يناسب الكوب المزدوج 12 أونصة. يباع بأكمام من 50.', categoryId: categories.bags.id, factoryId: desert.id, moq: 1000, price: '0.12', threshold: 20000, lead: 9, material: 'PS', dimensions: '90 mm', colour: 'Black', industry: 'food-service', image: '/images/bags.svg' },
    { slug: 'cold-cup-16', name: 'Cold cup 16oz', nameAr: 'كوب بارد 16 أونصة', description: 'PET cold cup for juice and iced drinks. Flat lid included in the price.', descriptionAr: 'كوب بارد للعصير والمشروبات المثلجة. الغطاء المسطح ضمن السعر.', categoryId: categories.bags.id, factoryId: desert.id, moq: 500, price: '0.33', threshold: 20000, lead: 10, material: 'PET', dimensions: '16 oz', colour: 'Clear', industry: 'food-service', image: '/images/bags.svg' },
    { slug: 'mailer-a5', name: 'A5 mailer', nameAr: 'ظرف شحن A5', description: 'Die-cut mailer for books, apparel and small parcels. List price up to 3,000 units.', descriptionAr: 'ظرف مقصوص للكتب والملابس والطرود الصغيرة. سعر قائمة حتى 3000 حبة.', categoryId: categories.mailers.id, factoryId: gulf.id, moq: 200, price: '1.90', threshold: 3000, lead: 8, material: 'Corrugated board', dimensions: '230 × 160 × 50 mm', colour: 'Kraft', industry: 'retail', image: '/images/mailer.svg' },
    { slug: 'cocktail-napkin', name: 'Cocktail napkin', nameAr: 'منديل كوكتيل', description: '2-ply cocktail napkin. One-colour print. Limited until the next converting run.', descriptionAr: 'منديل كوكتيل طبقتين. طباعة بلون واحد. الكمية محدودة حتى التشغيل التالي.', categoryId: categories.napkins.id, factoryId: desert.id, moq: 2000, price: '0.05', threshold: 50000, lead: 6, material: 'Tissue', dimensions: '250 × 250 mm', colour: 'White', industry: 'food-service', stock: 'limited', image: '/images/napkin.svg' },
  ];
  for (const item of more) await product(item);

  await prisma.wishlistItem.create({ data: { userId: buyer.id, productId: pizza12.id } });

  const address = await prisma.address.findFirst({ where: { companyId: lusail.id } });
  const orderTotal = new Prisma.Decimal('370.00');
  const shares = splitByPercent(toFils(orderTotal), [50, 50]);
  const placed = await prisma.order.create({
    data: {
      number: 'PU-10001',
      companyId: lusail.id,
      factoryId: gulf.id,
      status: 'PAYMENT',
      subtotal: orderTotal,
      total: orderTotal,
      leadTimeDays: 5,
      addressSnapshot: address || {},
      termsSnapshot: { templateName: 'Half and half' },
      items: {
        create: [{ productId: pizza12.id, name: pizza12.name, quantity: 200, unitPrice: new Prisma.Decimal('1.85'), lineTotal: orderTotal }],
      },
      installments: {
        create: [
          {
            label: 'To start production',
            sequence: 1,
            percentage: 50,
            amount: fromFils(shares[0]),
            trigger: 'ON_ORDER',
            gate: 'PRODUCTION',
            dueDate: new Date(),
            status: 'DUE',
            reference: 'PU-10001-1',
          },
          {
            label: 'Before dispatch',
            sequence: 2,
            percentage: 50,
            amount: fromFils(shares[1]),
            trigger: 'ON_DELIVERY',
            gate: 'DISPATCH',
            status: 'SCHEDULED',
            reference: 'PU-10001-2',
          },
        ],
      },
    },
  });

  await prisma.order.create({
    data: {
      number: 'PU-10002',
      companyId: cornice.id,
      factoryId: gulf.id,
      status: 'PAYMENT',
      subtotal: new Prisma.Decimal('640.00'),
      total: new Prisma.Decimal('640.00'),
      leadTimeDays: 5,
      addressSnapshot: corniceAddress,
      termsSnapshot: { templateName: 'Pay in full on order' },
      items: {
        create: [{ productId: pizza12.id, name: pizza12.name, quantity: 400, unitPrice: new Prisma.Decimal('1.60'), lineTotal: new Prisma.Decimal('640.00') }],
      },
      installments: {
        create: [{
          label: 'On order',
          sequence: 1,
          percentage: 100,
          amount: new Prisma.Decimal('640.00'),
          trigger: 'ON_ORDER',
          gate: 'NONE',
          dueDate: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
          status: 'OVERDUE',
          reference: 'PU-10002-1',
        }],
      },
    },
  });

  await prisma.order.create({
    data: {
      number: 'PU-10003',
      companyId: lusail.id,
      factoryId: desert.id,
      status: 'PAYMENT',
      subtotal: new Prisma.Decimal('220.00'),
      total: new Prisma.Decimal('220.00'),
      leadTimeDays: 7,
      addressSnapshot: address || {},
      termsSnapshot: { templateName: 'Pay in full on order', fallbackReason: 'Desert Pack has not opted into deferred payment.' },
      termsFallbackReason: 'Desert Pack has not opted into deferred payment, so this order uses pay-in-full on order.',
      items: {
        create: [{ name: 'Kraft carrier bag', quantity: 200, unitPrice: new Prisma.Decimal('1.10'), lineTotal: new Prisma.Decimal('220.00') }],
      },
      installments: {
        create: [{
          label: 'On order',
          sequence: 1,
          percentage: 100,
          amount: new Prisma.Decimal('220.00'),
          trigger: 'ON_ORDER',
          gate: 'NONE',
          dueDate: new Date(),
          status: 'PROOF_SUBMITTED',
          reference: 'PU-10003-1',
          proofUrl: null,
        }],
      },
    },
  });

  const rfq = await prisma.rfq.create({
    data: {
      reference: 'RFQ-1044',
      companyId: lusail.id,
      status: 'QUOTED',
      notes: 'Opening week in Lusail. Need food-contact print and a matching bag.',
      requiredBy: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      addressId: address?.id,
      items: {
        create: [
          { productId: pizza12.id, name: '12 inch pizza box', quantity: 2000 },
          { name: 'Matching carrier bag', quantity: 2000, notes: 'Same orange and navy arc' },
        ],
      },
    },
    include: { items: true },
  });

  await prisma.quotation.create({
    data: {
      rfqId: rfq.id,
      factoryId: gulf.id,
      total: new Prisma.Decimal('5100.00'),
      leadTimeDays: 10,
      notes: 'Boxes only. Bags would need a partner.',
      validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      items: {
        create: [
          { rfqItemId: rfq.items[0].id, productId: pizza12.id, name: '12 inch pizza box', quantity: 2000, unitPrice: new Prisma.Decimal('1.45') },
          { rfqItemId: rfq.items[1].id, name: 'Matching carrier bag', quantity: 2000, unitPrice: new Prisma.Decimal('1.10') },
        ],
      },
    },
  });
  await prisma.quotation.create({
    data: {
      rfqId: rfq.id,
      factoryId: desert.id,
      total: new Prisma.Decimal('5600.00'),
      leadTimeDays: 8,
      notes: 'Both lines, stock orange print.',
      validUntil: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      items: {
        create: [
          { rfqItemId: rfq.items[0].id, name: '12 inch pizza box', quantity: 2000, unitPrice: new Prisma.Decimal('1.70') },
          { rfqItemId: rfq.items[1].id, name: 'Matching carrier bag', quantity: 2000, unitPrice: new Prisma.Decimal('1.10') },
        ],
      },
    },
  });

  await prisma.notification.createMany({
    data: [
      { userId: buyer.id, title: 'Payment due', body: 'PU-10001-1 for QAR 185.00 is due now.', link: '/account/invoices' },
      { userId: buyer.id, title: 'Quotes ready', body: 'Two factories priced RFQ-1044.', link: `/account/quotes/${rfq.id}`, read: false },
    ],
  });

  console.log('Seeded PackUp. Password for every demo account: Packup123!');
  console.log('buyer@packup.qa  factory@packup.qa  desert@packup.qa  admin@packup.qa  overdue@packup.qa');
  console.log('Sample order', placed.number);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
