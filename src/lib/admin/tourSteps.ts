import type { Role } from "@/lib/admin/session";

export type TourLang = "fr" | "ar" | "en";

export interface TourStep {
  selector: string;
  title: Record<TourLang, string>;
  body: Record<TourLang, string>;
  /** Optional roles filter; if omitted, visible to all roles that can access the page */
  roles?: Role[];
}

export interface PageTourDefinition {
  match: (pathname: string) => boolean;
  pageName: Record<TourLang, string>;
  steps: TourStep[];
}

export const GLOBAL_TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="sidebar-search"]',
    title: {
      fr: "🔍 Recherche Rapide dans le Menu",
      ar: "🔍 البحث السريع في القائمة",
      en: "🔍 Quick Menu Search",
    },
    body: {
      fr: "Tapez n'importe quel mot-clé (caisse, stock, facture, promo, client) pour filtrer instantanément toutes vos pages sans devoir scroller.",
      ar: "اكتب أي كلمة مفتاحية (كاسة، مخزون، فاتورة، تخفيض) للوصول الفوري لأي صفحة دون الحاجة للتمرير.",
      en: "Type any keyword (pos, stock, invoice, promo) to filter all admin pages instantly without scrolling.",
    },
  },
  {
    selector: '[data-tour="nav-pos"]',
    roles: ["owner", "admin", "staff", "cashier"],
    title: {
      fr: "🛒 Point de Vente (POS)",
      ar: "🛒 نقطة البيع (الكاسة)",
      en: "🛒 Point of Sale (POS)",
    },
    body: {
      fr: "Regroupe 3 outils : la Caisse Enregistreuse pour encaisser en boutique, les Sessions & Clôtures Z pour compter l'argent, et le Carnet Crédit (Ájel) pour suivre les dettes clients.",
      ar: "يضم 3 أدوات: الكاسة للبيع المباشر، الجلسات وإغلاق Z لمراقبة الصندوق، ودفتر الديون (الآجل) لمتابعة مستحقات الحرفاء.",
      en: "Includes 3 tools: POS Terminal for in-store checkout, Sessions & Z-Closures for cash control, and Ájel Credit ledger.",
    },
  },
  {
    selector: '[data-tour="nav-management"]',
    roles: ["owner", "admin", "staff"],
    title: {
      fr: "⚡ Gestion Quotidienne",
      ar: "⚡ الإدارة اليومية",
      en: "⚡ Daily Management",
    },
    body: {
      fr: "Contient le Tableau de bord (vue globale), les Commandes (avec badge orange du nombre en attente) et les Clients (historique & coordonnées).",
      ar: "يحتوي على لوحة القيادة، الطلبات (مع عداد الطلبات المعلقة)، وقائمة الحرفاء وسجل مشترياتهم.",
      en: "Contains the Dashboard, Orders (with live pending badge), and Customers directory.",
    },
  },
  {
    selector: '[data-tour="nav-catalog"]',
    roles: ["owner", "admin", "staff"],
    title: {
      fr: "🏷️ Catalogue & Stock",
      ar: "🏷️ الكتالوج والمخزون",
      en: "🏷️ Catalog & Inventory",
    },
    body: {
      fr: "Gérez vos Produits (tailles, couleurs, photos), Catégories, Inventaire multi-dépôts, Codes Promo et Imports CSV en masse.",
      ar: "أدر منتجاتك (المقاسات، الألوان، الصور)، الفئات، المخزون، أكواد الخصم، واستيراد CSV.",
      en: "Manage Products (sizes, colors, photos), Categories, Multi-location Inventory, Promos, and CSV Imports.",
    },
  },
  {
    selector: '[data-tour="nav-purchasing"]',
    roles: ["owner", "admin", "accountant"],
    title: {
      fr: "🏭 Achats & Fournisseurs",
      ar: "🏭 المشتريات والموردون",
      en: "🏭 Purchasing & Suppliers",
    },
    body: {
      fr: "Créez des bons de commande fournisseurs, réceptionnez vos colis (mise à jour auto du stock et du PMP), gérez factures, paiements et TVA déductible.",
      ar: "أنشئ طلبات الشراء، استلم البضائع (مع تحديث المخزون والتكلفة المتوسطة تلقائياً)، وتابع الفواتير والضريبة.",
      en: "Create supplier POs, receive goods (auto-updating stock & PMP), and track supplier invoices, payables, and VAT.",
    },
  },
  {
    selector: '[data-tour="nav-treasury"]',
    roles: ["owner", "admin", "accountant"],
    title: {
      fr: "🏦 Trésorerie & Finances",
      ar: "🏦 الخزينة والمالية",
      en: "🏦 Treasury & Finance",
    },
    body: {
      fr: "Suivez vos comptes Espèces & Banque, enregistrez vos dépenses (loyer, pub), réconciliez les versements COD des livreurs et consultez votre bénéfice net (P&L).",
      ar: "تابع حسابات الكاش والبنك، سجّل المصاريف، سوِّ مستحقات شركات التوصيل (COD)، وراقب صافي الربح (P&L).",
      en: "Track Cash & Bank accounts, record expenses, settle courier COD payouts, and view your Profit & Loss (P&L).",
    },
  },
  {
    selector: '[data-tour="nav-analytics"]',
    roles: ["owner", "admin", "staff", "accountant"],
    title: {
      fr: "📈 Statistiques, Rapports & Audit",
      ar: "📈 الإحصائيات والتقارير والتدقيق",
      en: "📈 Analytics, Reports & Audit",
    },
    body: {
      fr: "Analysez les clics, favoris, temps passé et heures de pointe dans Analyses ; exportez Excel/CSV TVA dans Rapports ; vérifiez chaque action dans Journal d'audit.",
      ar: "حلّل النقرات والمفضلة ومدة التصفح وساعات الذروة؛ صدّر تقارير Excel/CSV للضريبة؛ وراجع سجل الأمان.",
      en: "Inspect clicks, wishlists, time on site & peak hours in Analytics; export tax XLSX/CSV in Reports; audit actions.",
    },
  },
  {
    selector: '[data-tour="nav-config"]',
    title: {
      fr: "⚙️ Configuration, Équipe & Guide",
      ar: "⚙️ الإعدادات والفريق والدليل",
      en: "⚙️ Configuration, Team & Guide",
    },
    body: {
      fr: "Personnalisez le thème, gérez les notifications & automatisations, créez vos comptes Caissier/Staff dans Équipe, réglez vos zones de livraison dans Paramètres.",
      ar: "خصّص المظهر، أدر الإشعارات والأتمتة، أضف حسابات الكاشير والموظفين، واضبط مناطق التوصيل.",
      en: "Customize storefront theme, manage notifications & automations, create Cashier/Staff accounts, and configure shipping.",
    },
  },
  {
    selector: '[data-tour="ai-copilot"]',
    roles: ["owner", "admin", "staff"],
    title: {
      fr: "🤖 Co-pilote IA Administrateur",
      ar: "🤖 المساعد الذكي للإدارة",
      en: "🤖 Admin AI Co-pilot",
    },
    body: {
      fr: "Disponible partout : demandez un bilan, créez une promo, ajustez un stock ou confirmez une commande. Toute action exige votre clic de confirmation avant exécution.",
      ar: "متاح دائماً: اطلب ملخص المبيعات، إنشاء كود خصم، تعديل المخزون أو تأكيد طلبية مع بطاقة تأكيد آمنة.",
      en: "Available everywhere: query sales, create promos, adjust stock, or confirm orders with Human Confirmation Cards.",
    },
  },
  {
    selector: '[data-tour="language-switcher"]',
    title: {
      fr: "🌐 Sélecteur de Langue (FR / AR / EN)",
      ar: "🌐 تغيير اللغة (عربي / فرنسي / إنجليزي)",
      en: "🌐 Language Switcher (FR / AR / EN)",
    },
    body: {
      fr: "Changez la langue de toute l'interface et de cette visite guidée à tout moment.",
      ar: "غيّر لغة الواجهة بالكامل وهذه الجولة التعليمية في أي وقت.",
      en: "Switch the entire admin interface and this guided tour between French, Arabic, and English.",
    },
  },
];

export const PAGE_TOURS: PageTourDefinition[] = [
  // 1. DASHBOARD (/admin)
  {
    match: (p) => p === "/admin" || p === "/admin/",
    pageName: { fr: "Tableau de bord", ar: "لوحة القيادة", en: "Dashboard" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "📊 Cartes KPI Animées & Progression",
          ar: "📊 مؤشرات الأداء المباشرة",
          en: "📊 Live Animated KPI Cards",
        },
        body: {
          fr: "En haut de page, 5 cartes résument vos revenus (7j), visiteurs uniques, commandes en attente, taille du catalogue et alertes de stock critique.",
          ar: "في أعلى الصفحة، تعرض 5 بطاقات المداخيل، الزوار، الطلبات المعلقة، عدد المنتجات، وتنبيهات المخزون الحرج.",
          en: "Top KPI cards summarize 7-day revenue, unique visitors, pending orders, catalog size, and critical stock alerts.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "📈 Graphique 7 Jours & Top Produits",
          ar: "📈 منحنى 7 أيام وأفضل المنتجات",
          en: "📈 7-Day Trend Chart & Top Funnel",
        },
        body: {
          fr: "Le graphique compare les revenus aux visiteurs sur 7 jours. Juste à côté, le Top 5 Produits montre les vues, ajouts panier et ventes.",
          ar: "يقارن الرسم البياني بين المداخيل والزوار خلال 7 أيام، وبجانبه أكثر 5 منتجات مشاهدةً ومبيعاً.",
          en: "The SVG chart compares revenue vs. visitors over 7 days, paired with the Top 5 product conversion funnel.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🛍️ Commandes Récentes & Alertes Rupture",
          ar: "🛍️ أحدث الطلبات وتنبيهات النفاذ",
          en: "🛍️ Recent Orders & Restock Alerts",
        },
        body: {
          fr: "En bas : cliquez sur une commande récente pour l'ouvrir directement, ou sur un article en alerte (≤ 3 en stock) pour le réapprovisionner.",
          ar: "في الأسفل: اضغط على أي طلب لفتحه مباشرة، أو على أي منتج قارب على النفاذ لإعادة تزويده.",
          en: "At the bottom: click any recent order to process it, or jump straight to restock low-inventory variants.",
        },
      },
    ],
  },

  // 2. ORDERS (/admin/orders)
  {
    match: (p) => p.startsWith("/admin/orders"),
    pageName: { fr: "Commandes", ar: "الطلبات", en: "Orders" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🔍 Filtres par Statut & Recherche N°",
          ar: "🔍 تصفية حسب الحالة والبحث بالرقم",
          en: "🔍 Status Filters & Order # Search",
        },
        body: {
          fr: "Filtrez en 1 clic par En attente, Confirmée, Expédiée, Livrée, Annulée ou Retournée, ou tapez un numéro de commande (#63) pour le trouver instantanément.",
          ar: "صفِّ الطلبات بنقرة واحدة (قيد الانتظار، مؤكد، مشحون، مسلّم، ملغى) أو ابحث مباشرة برقم الطلب.",
          en: "Filter by Pending, Confirmed, Shipped, Delivered, Cancelled or Returned, or search by order number.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "✅ Cycle de Vie, Stock & Facturation",
          ar: "✅ تأكيد الطلب، المخزون والفاتورة",
          en: "✅ Lifecycle, Stock & Invoicing",
        },
        body: {
          fr: "En ouvrant une commande : Confirmer notifie le client ; Expédier & Livrer mettent à jour le suivi ; Annuler réintègre automatiquement le stock ; Facturer génère la facture officielle tunisienne (TVA + Timbre).",
          ar: "عند فتح الطلب: التأكيد يرسل إشعاراً للحريف؛ الإلغاء يُرجع المخزون تلقائياً؛ والفاتورة تُنشئ الفاتورة الرسمية.",
          en: "Inside an order: Confirm notifies the buyer, Cancel automatically restores stock, and Issue Invoice creates the official TN tax invoice.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "➕ Commande Manuelle (Téléphone / Instagram)",
          ar: "➕ إنشاء طلب يدوي (هاتف / إنستغرام)",
          en: "➕ Manual Order Creation",
        },
        body: {
          fr: "Le bouton '+ Nouvelle commande' permet de saisir une commande prise par téléphone ou DM Instagram tout en déduisant le stock et en calculant la livraison.",
          ar: "زر 'طلب جديد' يتيح تسجيل طلبات الهاتف أو إنستغرام مع خصم المخزون وحساب التوصيل تلقائياً.",
          en: "Use '+ New Order' to log phone or Instagram DM orders with automatic stock deduction and shipping calculation.",
        },
      },
    ],
  },

  // 3. PRODUCTS (/admin/products)
  {
    match: (p) => p.startsWith("/admin/products"),
    pageName: { fr: "Produits & Variantes", ar: "المنتجات والمقاسات", en: "Products & Variants" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🌍 Fiche Multilingue, Slug & TVA",
          ar: "🌍 الاسم والوصف متعدد اللغات والضريبة",
          en: "🌍 Multilingual Info, Slug & VAT",
        },
        body: {
          fr: "Basculez entre les onglets Français, Arabe et Anglais pour saisir nom et description. Le slug URL se génère automatiquement et vous choisissez le taux de TVA (0%, 7%, 13%, 19%).",
          ar: "بدّل بين تبويبات العربية والفرنسية والإنجليزية لإدخال الاسم والوصف، واختر نسبة الضريبة (TVA).",
          en: "Switch FR/AR/EN tabs for localized names and descriptions, with auto-slug and Tunisian VAT rate selection.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🎨 Photos & Détection Auto de Couleur",
          ar: "🎨 رفع الصور واكتشاف اللون تلقائياً",
          en: "🎨 Photos & Auto Color Detection",
        },
        body: {
          fr: "Glissez-déposez vos photos : l'outil extrait la couleur dominante de chaque photo et vous propose un bouton '+ Variante' pour créer la déclinaison liée en 1 clic.",
          ar: "اسحب الصور وأفلتها: يكتشف النظام اللون السائد تلقائياً ويتيح إنشاء المتغير المرتبط بالصورة بضغطة واحدة.",
          en: "Drag & drop photos: dominant color is extracted automatically with a 1-click '+ Variant' button linked to that photo.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "✨ Générateur Tailles & Couleurs + SKUs",
          ar: "✨ مولّد جدول المقاسات والألوان",
          en: "✨ Size & Color Matrix Generator",
        },
        body: {
          fr: "Cliquez sur 'Générateur Tailles & Couleurs' (Vêtements XS–3XL ou Chaussures 36–46), réglez la quantité par taille, choisissez les couleurs et générez toute la grille + SKUs automatiquement.",
          ar: "استخدم 'مولّد المقاسات والألوان' (ملابس أو أحذية) لتحديد الكمية لكل مقاس وإنشاء كل المتغيرات والرموز تلقائياً.",
          en: "Open the Size & Color Generator (Clothing or Shoes), set per-size quantities, pick colors, and generate the full matrix & SKUs.",
        },
      },
    ],
  },

  // 4. ANALYTICS (/admin/analytics)
  {
    match: (p) => p.startsWith("/admin/analytics"),
    pageName: { fr: "Analyses & Trafic", ar: "التحليلات والزوار", en: "Analytics & Traffic" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "📅 Périodes, Export CSV & Audience",
          ar: "📅 الفترات، التصدير، وجمهور المتجر",
          en: "📅 Date Ranges, CSV & Demographics",
        },
        body: {
          fr: "Choisissez Aujourd'hui, 7j, 30j, Ce mois ou Année. Visualisez appareils (Mobile/PC), sources (Instagram/Direct), segments (Femme/Homme/Enfant) et top gouvernorats.",
          ar: "اختر الفترة الزمنية وشاهد نوع الأجهزة، مصادر الزيارات، نسبة النساء/الرجال، وأكثر الولايات طلباً.",
          en: "Filter by Today, 7d, 30d, Month, or Year to inspect devices, traffic sources, gender segments, and governorates.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🔀 Logigramme du Parcours Client",
          ar: "🔀 مخطط مسار العميل التفاعلي",
          en: "🔀 Customer Journey Flowchart",
        },
        body: {
          fr: "En bas de page, ce logigramme montre le taux de passage à chaque étape : Visiteurs → Clics → Vues → Favoris → Panier → Checkout → Commandes.",
          ar: "يوضح هذا المخطط نسبة التحويل في كل مرحلة: الزوار ← النقرات ← المشاهدات ← المفضلة ← السلة ← الطلبات.",
          en: "Visualizes step-by-step drop-off and conversion from Visitors → Clicks → Views → Wishlists → Cart → Checkout → Orders.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🕒 Heures de Pointe, Temps Passé & Favoris",
          ar: "🕒 ساعات الذروة، مدة البقاء والمفضلة",
          en: "🕒 Peak Hours, Time on Site & Likes",
        },
        body: {
          fr: "Le graphique 00h–23h révèle l'heure exacte où vos clients achètent. Les classements montrent les produits les plus aimés (♥), les mieux notés (★) et les plus cliqués.",
          ar: "يكشف الرسم الساعي (00–23) وقت الذروة، مع قوائم أكثر المنتجات إعجاباً وتقييماً ونقراً ومدة البقاء.",
          en: "The 24h chart highlights peak shopping hours, alongside Most Liked/Rated, Most Clicked, and Time-Spent-Per-Page.",
        },
      },
    ],
  },

  // 5. POS (/admin/pos)
  {
    match: (p) => p === "/admin/pos" || p === "/admin/pos/",
    pageName: { fr: "Caisse Enregistreuse (POS)", ar: "نقطة البيع (الكاسة)", en: "POS Register" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🔎 Scan Code-barres & Recherche Rapide",
          ar: "🔎 مسح الباركود والبحث السريع",
          en: "🔎 Barcode Scan & Fast Search",
        },
        body: {
          fr: "Scannez un code-barres ou tapez le nom/SKU du produit pour l'ajouter instantanément au ticket de caisse avec son prix TTC et son stock réel.",
          ar: "امسح الباركود أو ابحث بالاسم/الرمز لإضافة المنتج فوراً إلى الفاتورة مع التحقق من المخزون.",
          en: "Scan a barcode or search by name/SKU to add items to the register ticket with live stock checks.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "💳 Encaissement (Cash, Carte, Mixte, Ájel)",
          ar: "💳 طرق الدفع (نقد، بطاقة، مختلط، آجل)",
          en: "💳 Split & Ájel Payments",
        },
        body: {
          fr: "Acceptez Espèces, Carte bancaire, Paiement Mixte (ex: 50 DT cash + reste carte) ou Crédit Client (Ájel). La monnaie à rendre est calculée automatiquement.",
          ar: "اقبل الدفع نقداً أو بالبطاقة أو مختلطاً أو بالآجل، مع حساب الباقي للعميل تلقائياً.",
          en: "Accept Cash, Card, Split payments, or Customer Credit (Ájel) with automatic change calculation.",
        },
      },
    ],
  },

  // 6. POS SESSIONS (/admin/pos/sessions)
  {
    match: (p) => p.startsWith("/admin/pos/sessions"),
    pageName: { fr: "Sessions & Clôtures Z", ar: "الجلسات وإغلاق Z", en: "Sessions & Z-Close" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "💰 Ouverture, Mouvements & Clôture Z",
          ar: "💰 فتح الجلسة، الحركات وإغلاق Z",
          en: "💰 Open, Cash In/Out & Z-Report",
        },
        body: {
          fr: "Ouvrez la caisse avec le fond initial, enregistrez les entrées/sorties d'espèces en journée, et clôturez le soir pour générer le Rapport Z et vérifier l'écart de caisse.",
          ar: "افتح الجلسة برصيد البداية، سجّل السحب والإيداع، وأغلق الجلسة مساءً لاستخراج تقرير Z.",
          en: "Open with starting float, log manual Cash In/Out, and close at shift end to generate the official Z-Report.",
        },
      },
    ],
  },

  // 7. POS CREDIT (/admin/pos/credit)
  {
    match: (p) => p.startsWith("/admin/pos/credit"),
    pageName: { fr: "Carnet Crédit (Ájel)", ar: "دفتر الديون (الآجل)", en: "Customer Credit (Ájel)" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "📒 Suivi des Crédits & Remboursements",
          ar: "📒 متابعة الديون والتسديد",
          en: "📒 Credit Ledger & Repayments",
        },
        body: {
          fr: "Consultez le solde dû de chaque client, son plafond autorisé, et enregistrez ses versements (partiels ou totaux) qui alimentent automatiquement votre trésorerie.",
          ar: "راقب رصيد كل حريف وسقفه المسموح، وسجّل الدفعات المستلمة لتحديث الخزينة تلقائياً.",
          en: "Track each customer's balance, credit limit, and record partial or full repayments synced with treasury.",
        },
      },
    ],
  },

  // 8. INVENTORY (/admin/inventory)
  {
    match: (p) => p.startsWith("/admin/inventory"),
    pageName: { fr: "Stock & Inventaire", ar: "المخزون والجرد", en: "Inventory & Stock" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🏬 Multi-Dépôts, Mouvements & Inventaire Physique",
          ar: "🏬 المستودعات، الحركات والجرد الفعلي",
          en: "🏬 Locations, Ledger & Stocktakes",
        },
        body: {
          fr: "Consultez le stock par dépôt, transférez des articles entre boutique et entrepôt, lancez un comptage physique (Stocktake), imprimez vos codes-barres et suivez la valorisation PMP.",
          ar: "تابع المخزون حسب الموقع، انقل البضائع بين المحل والمستودع، أجرِ الجرد الفعلي واطبع ملصقات الباركود.",
          en: "View stock per location, transfer between store/warehouse, run physical stocktakes, print barcodes, and check PMP valuation.",
        },
      },
    ],
  },

  // 9. AUTOMATIONS (/admin/automations)
  {
    match: (p) => p.startsWith("/admin/automations"),
    pageName: { fr: "Automatisations", ar: "الأتمتة وسير العمل", en: "Automations" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "⚡ Workflows Automatiques & Seuils",
          ar: "⚡ قواعد الأتمتة والإعدادات",
          en: "⚡ Automated Rules & Thresholds",
        },
        body: {
          fr: "Activez/désactivez chaque règle (alerte stock critique, relance avis J+3 après livraison, commandes en attente > 24h, bilan quotidien) et ajustez ses seuils.",
          ar: "فعّل أو أوقف كل قاعدة (تنبيه نفاذ المخزون، طلب تقييم بعد التوصيل، تنبيه الطلبات المعلقة، الملخص اليومي).",
          en: "Toggle rules ON/OFF (low-stock alert, post-delivery review invite, stale pending orders, daily digest) and tune thresholds.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "▶ Exécution Manuelle & Historique",
          ar: "▶ التشغيل اليدوي وسجل التنفيذ",
          en: "▶ Manual Trigger & Run History",
        },
        body: {
          fr: "Cliquez sur 'Tout exécuter maintenant' ou '▶ Tester' pour lancer un cycle immédiatement et voir les notifications générées dans le tableau d'historique.",
          ar: "اضغط على 'تشغيل الكل الآن' لاختبار القواعد فوراً ومشاهدة سجل التنفيذ بالأسفل.",
          en: "Click 'Run All Now' or '▶ Test' to trigger workflows immediately and inspect results in the execution log.",
        },
      },
    ],
  },

  // 10. SETTINGS (/admin/settings)
  {
    match: (p) => p.startsWith("/admin/settings"),
    pageName: { fr: "Paramètres", ar: "الإعدادات", en: "Settings" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "🚚 Zones de Livraison Régionales (Tunisie)",
          ar: "🚚 مناطق وأسعار التوصيل (تونس)",
          en: "🚚 Regional Shipping Zones (Tunisia)",
        },
        body: {
          fr: "Configurez les frais, délais et seuils de livraison gratuite par région (Grand Tunis, Sahel, Cap Bon, Sfax, Sud). Le checkout client recalcule tout côté serveur en millimes.",
          ar: "حدد أسعار التوصيل ومدة التسليم وحد الشحن المجاني لكل ولاية. صفحة الدفع تحسب السعر تلقائياً من السيرفر.",
          en: "Configure fees, delivery times, and free-shipping thresholds across Tunisia's 24 governorates.",
        },
      },
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "💳 Paiement en Ligne & Identité Fiscale",
          ar: "💳 الدفع الإلكتروني والبيانات الضريبية",
          en: "💳 Payment Providers & Tax Identity",
        },
        body: {
          fr: "Activez Konnect / Flouci / Paiement à la livraison (clés chiffrées AES-256-GCM) et renseignez votre Matricule Fiscal pour vos factures officielles.",
          ar: "فعّل الدفع الإلكتروني أو الدفع عند الاستلام وأدخل المعرف الجبائي للفواتير الرسمية.",
          en: "Configure payment gateways (AES-256-GCM encrypted) and your Tunisian tax ID for official invoices.",
        },
      },
    ],
  },

  // 11. TEAM (/admin/team)
  {
    match: (p) => p.startsWith("/admin/team"),
    pageName: { fr: "Équipe & Rôles", ar: "الفريق والصلاحيات", en: "Team & Roles" },
    steps: [
      {
        selector: '[data-tour="main-workspace"]',
        title: {
          fr: "✨ Création de Comptes & Séparation des Rôles",
          ar: "✨ إنشاء الحسابات وتوزيع الصلاحيات",
          en: "✨ Member Accounts & Role Isolation",
        },
        body: {
          fr: "Ajoutez des membres avec le rôle exact : Caissier (POS uniquement), Staff (Commandes, Produits & Stats), Comptable (Trésorerie & Rapports) ou Admin. Mot de passe généré + MFA obligatoire.",
          ar: "أضف أعضاء الفريق حسب الدور: كاشير (للكاسة فقط)، موظف (للطلبات والمنتجات والإحصائيات)، محاسب (للمالية)، أو مسؤول.",
          en: "Create accounts with strict roles: Cashier (POS only), Staff (Orders, Products & Stats), Accountant (Finance), or Admin.",
        },
      },
    ],
  },
];

export function getPageTourForPath(pathname: string): PageTourDefinition | null {
  for (const def of PAGE_TOURS) {
    if (def.match(pathname)) return def;
  }
  return null;
}

export function getGlobalTourForRole(role: Role): TourStep[] {
  return GLOBAL_TOUR_STEPS.filter((s) => !s.roles || s.roles.includes(role));
}
