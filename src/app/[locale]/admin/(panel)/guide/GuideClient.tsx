"use client";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { Role } from "@/lib/admin/session";

type GuideTab = "admin" | "staff" | "cashier" | "accountant";

interface GuideModule {
  id: string;
  icon: string;
  title: string;
  href: string;
  purpose: string;
  steps: string[];
  tip: string;
}

const MODULES_BY_ROLE: Record<GuideTab, GuideModule[]> = {
  cashier: [
    {
      id: "pos-terminal",
      icon: "🖥️",
      title: "Caisse Enregistreuse (POS)",
      href: "/admin/pos",
      purpose:
        "Encaisser les clients en boutique physique rapidement, scanner les codes-barres, appliquer des remises et imprimer le ticket de caisse.",
      steps: [
        "Ouvrez d'abord une session de caisse avec votre fond de caisse initial (ex: 100 DT).",
        "Recherchez un article par nom, SKU ou code-barres, puis cliquez dessus pour l'ajouter au ticket.",
        "Choisissez le mode de paiement : Espèces, Carte bancaire, Paiement mixte (Cash + Carte) ou Crédit client (Ájel).",
        "Validez la vente : le stock est déduit automatiquement en temps réel et le numéro de ticket TK- est généré.",
      ],
      tip: "Les remises au-delà de 10% nécessitent la validation d'un administrateur.",
    },
    {
      id: "pos-sessions",
      icon: "💰",
      title: "Sessions & Clôtures Z",
      href: "/admin/pos/sessions",
      purpose:
        "Contrôler l'argent en caisse au début et à la fin de votre service (journée) et générer le rapport Z officiel.",
      steps: [
        "En début de journée, ouvrez une nouvelle session en saisissant le montant exact en caisse.",
        "En cours de journée, enregistrez toute entrée ou sortie manuelle d'espèces (Cash In / Cash Out) avec un motif.",
        "En fin de journée, comptez la caisse réelle et cliquez sur Clôturer (Rapport Z) pour vérifier que l'écart est à 0.",
      ],
      tip: "Ne quittez jamais la boutique sans clôturer votre session Z du jour.",
    },
    {
      id: "pos-credit",
      icon: "📒",
      title: "Carnet Crédit (Ájel / آجل)",
      href: "/admin/pos/credit",
      purpose:
        "Suivre les clients qui achètent à crédit en magasin et enregistrer leurs remboursements partiels ou complets.",
      steps: [
        "Sélectionnez un client dans la liste pour consulter son solde dû et sa limite de crédit autorisée.",
        "Lorsqu'un client rembourse une somme, cliquez sur Enregistrer un paiement et indiquez le montant versé.",
        "Le solde du client et la trésorerie sont mis à jour instantanément.",
      ],
      tip: "Le système bloque automatiquement un nouveau crédit si le plafond du client est dépassé.",
    },
  ],

  staff: [
    {
      id: "staff-dashboard",
      icon: "📊",
      title: "Tableau de bord Opérationnel",
      href: "/admin",
      purpose:
        "Avoir une vue instantanée de l'activité du jour : nouvelles commandes, visiteurs, ventes récentes et alertes de rupture.",
      steps: [
        "Consultez les cartes KPI animées en haut pour suivre les visites et commandes des 7 derniers jours.",
        "Vérifiez le bloc Alertes Stock Critique pour identifier les articles à réapprovisionner en priorité.",
        "Cliquez directement sur une commande récente pour la traiter.",
      ],
      tip: "Le badge orange sur 'Commandes' dans le menu indique le nombre de commandes en attente de confirmation.",
    },
    {
      id: "staff-orders",
      icon: "🛍️",
      title: "Traitement des Commandes",
      href: "/admin/orders",
      purpose:
        "Confirmer les commandes clients par téléphone, préparer les colis et suivre les expéditions.",
      steps: [
        "Filtrez par statut 'En attente' (pending) pour voir les nouvelles commandes.",
        "Ouvrez la commande, appelez le client au numéro affiché pour confirmer l'adresse et le montant.",
        "Cliquez sur Confirmer, puis Expédier lors de la remise au livreur, et enfin Livrée après réception.",
      ],
      tip: "Chaque changement de statut envoie automatiquement une notification au client si l'option est active.",
    },
    {
      id: "staff-products",
      icon: "📦",
      title: "Catalogue, Photos & Tailles/Couleurs",
      href: "/admin/products",
      purpose:
        "Ajouter de nouveaux vêtements/chaussures, gérer les photos et mettre à jour les quantités par taille et couleur.",
      steps: [
        "Importez vos photos : l'assistant détecte automatiquement la couleur dominante et propose de créer la variante associée.",
        "Utilisez le 'Générateur Tailles & Couleurs' pour créer en 1 clic toute la matrice (XS→3XL ou 36→46) avec le stock par taille.",
        "Liez chaque variante à sa photo correspondante pour que le client voie la bonne image en cliquant sur la couleur.",
      ],
      tip: "Utilisez '⚡ Auto-générer les SKUs' pour obtenir des références propres instantanément.",
    },
    {
      id: "staff-analytics",
      icon: "📈",
      title: "Statistiques, Favoris & Timing Clients",
      href: "/admin/analytics",
      purpose:
        "Comprendre quels produits attirent le plus de clics et de favoris, à quelle heure les clients achètent et combien de temps ils restent.",
      steps: [
        "Choisissez la période (Aujourd'hui, 7 jours, 30 jours, Mois) en haut à droite.",
        "Analysez le Logigramme du Parcours Client pour repérer où les visiteurs abandonnent.",
        "Consultez le graphique horaire (00h–23h) pour publier vos posts Instagram/Facebook juste avant l'heure de pointe.",
      ],
      tip: "Les produits avec beaucoup de clics et de favoris mais peu d'achats méritent souvent un ajustement de prix ou une promo.",
    },
    {
      id: "staff-pos",
      icon: "🖥️",
      title: "Caisse Enregistreuse (POS)",
      href: "/admin/pos",
      purpose: "Aider à l'encaissement en boutique physique lorsque nécessaire.",
      steps: [
        "Ouvrez une session de caisse, scannez/ajoutez les articles et encaissez.",
      ],
      tip: "Le stock en ligne et en boutique est unifié sur l'emplacement principal.",
    },
  ],

  admin: [
    {
      id: "admin-ai",
      icon: "🤖",
      title: "Co-pilote IA Administrateur (Bouton en bas à droite)",
      href: "/admin",
      purpose:
        "Votre assistant exécutif en temps réel pour analyser vos ventes, créer des promos, ajuster les stocks ou confirmer/annuler des commandes en langage naturel.",
      steps: [
        "Cliquez sur '🤖 Co-pilote IA' en bas à droite depuis n'importe quelle page admin.",
        "Posez une question ('Commandes en attente', 'Stock critique') ou demandez une action ('Ajoute 10 au stock de Jeans Noir taille M', 'Confirme la commande #63').",
        "L'IA affiche une carte jaune 'Validation Humaine Requise' : vérifiez les détails puis cliquez sur ✅ Confirmer & Exécuter.",
      ],
      tip: "Par sécurité, aucune écriture en base de données n'est jamais exécutée sans votre clic de confirmation.",
    },
    {
      id: "admin-shipping",
      icon: "🚚",
      title: "Zones de Livraison Régionales (Tunisie)",
      href: "/admin/settings",
      purpose:
        "Configurer des tarifs et délais de livraison précis pour les 24 gouvernorats tunisiens + le seuil de livraison gratuite.",
      steps: [
        "Allez dans Paramètres → Zones de Livraison Régionales.",
        "Modifiez le tarif (ex: Grand Tunis 7 DT, Sud 9.5 DT), le délai estimé et le seuil de gratuité (ex: 200 DT).",
        "Le calculateur de commande (/checkout) recalcule tout côté serveur en millimes automatiquement.",
      ],
      tip: "Le client voit immédiatement le nom de sa zone et le montant restant pour obtenir la livraison gratuite.",
    },
    {
      id: "admin-automations",
      icon: "⚡",
      title: "Automatisations & Workflows",
      href: "/admin/automations",
      purpose:
        "Automatiser les tâches répétitives : alertes de stock faible, relances d'avis clients 3 jours après livraison, rappels de commandes en attente et bilan quotidien.",
      steps: [
        "Activez ou désactivez chaque workflow selon vos besoins et ajustez ses seuils (ex: stock ≤ 5).",
        "Cliquez sur '▶ Tout exécuter maintenant' pour tester immédiatement et vérifier l'historique d'exécution.",
        "Configurez l'appel automatique périodique vers /api/cron/run-automations avec votre CRON_SECRET.",
      ],
      tip: "Toutes les alertes générées passent par la file sécurisée /admin/notifications avec anti-doublon.",
    },
    {
      id: "admin-erp",
      icon: "🏦",
      title: "ERP Complet : Achats, Stock & Trésorerie",
      href: "/admin/treasury",
      purpose:
        "Gérer vos fournisseurs, bons de commande, réceptions (calcul du PMP), comptes de trésorerie (Espèces/Banque), dépenses et compte de résultat (P&L).",
      steps: [
        "Achats (/admin/purchasing) : créez un bon de commande fournisseur, puis réceptionnez la marchandise pour mettre à jour le stock et le coût moyen pondéré.",
        "Trésorerie (/admin/treasury) : enregistrez vos dépenses (loyer, pub, transport) et les encaissements des sociétés de livraison (COD).",
        "Consultez /admin/treasury/pnl pour connaître votre bénéfice net réel.",
      ],
      tip: "Tous les mouvements financiers et de stock sont immuables (append-only) pour une comptabilité fiable.",
    },
    {
      id: "admin-team",
      icon: "✨",
      title: "Gestion d'Équipe & Rôles (Propriétaire)",
      href: "/admin/team",
      purpose:
        "Créer des comptes pour vos employés avec des accès strictement limités à leur métier (Caissier, Staff, Comptable, Admin).",
      steps: [
        "Allez dans Équipe, entrez l'email du collaborateur, choisissez son rôle (Caissier = POS uniquement ; Staff = Opérations & Stats ; Comptable = Finances & Rapports).",
        "Générez un mot de passe provisoire sécurisé (12+ caractères) et transmettez-le lui.",
        "À sa première connexion, la plateforme lui demandera d'activer la double authentification (MFA).",
      ],
      tip: "Le rôle Caissier est automatiquement redirigé vers la caisse et ne peut pas voir vos marges ou paramètres.",
    },
    {
      id: "admin-promos-custom",
      icon: "🎨",
      title: "Promotions, Thème & Apparence",
      href: "/admin/customization",
      purpose:
        "Personnaliser les couleurs, polices, bannières de votre boutique et lancer des codes promo.",
      steps: [
        "Dans Personnalisation, ajustez les couleurs de marque, la bannière d'accueil et les messages du bandeau.",
        "Dans Promotions (/admin/promotions), créez des codes en % ou en DT avec limite d'utilisation.",
      ],
      tip: "Les clients connectés bénéficient automatiquement de la remise membre VIP configurée.",
    },
  ],

  accountant: [
    {
      id: "acc-treasury",
      icon: "🏦",
      title: "Trésorerie, Dépenses & Livreurs",
      href: "/admin/treasury",
      purpose:
        "Suivre les soldes Espèces/Banque, enregistrer les charges avec TVA déductible et réconcilier les versements COD des livreurs.",
      steps: [
        "Consultez les comptes de trésorerie et effectuez des transferts internes (Caisse ↔ Banque).",
        "Enregistrez les factures de charges dans /admin/treasury/expenses.",
        "Validez les bordereaux de règlement des transporteurs dans /admin/treasury/couriers.",
      ],
      tip: "Utilisez le P&L (/admin/treasury/pnl) pour obtenir le résultat net HT/TTC.",
    },
    {
      id: "acc-reports",
      icon: "📈",
      title: "Rapports Fiscaux & Exports Comptables",
      href: "/admin/reports",
      purpose:
        "Exporter les journaux de ventes, la TVA collectée par taux (0%, 7%, 13%, 19%) et les achats au format Excel (.xlsx) ou CSV.",
      steps: [
        "Sélectionnez la plage de dates dans /admin/reports.",
        "Téléchargez l'export XLSX complet ou le journal CSV TVA.",
        "Consultez aussi /admin/purchasing/vat-report pour la TVA déductible sur achats.",
      ],
      tip: "Tous les montants en base sont stockés en millimes entiers pour zéro erreur d'arrondi.",
    },
  ],
};

const ROLE_TABS: { id: GuideTab; label: string; badge: string }[] = [
  { id: "admin", label: "👑 Admin / Propriétaire", badge: "Accès complet" },
  { id: "staff", label: "👔 Employé (Staff)", badge: "Opérations & Stats" },
  { id: "cashier", label: "🖥️ Caissier (POS)", badge: "Caisse uniquement" },
  { id: "accountant", label: "⚖️ Comptable", badge: "Finances & Rapports" },
];

export function GuideClient({ role, shopName }: { role: Role; shopName: string }) {
  const defaultTab: GuideTab =
    role === "cashier"
      ? "cashier"
      : role === "staff"
        ? "staff"
        : role === "accountant"
          ? "accountant"
          : "admin";

  const visibleTabs =
    role === "owner" || role === "admin"
      ? ROLE_TABS
      : ROLE_TABS.filter((t) => t.id === defaultTab);

  const [activeTab, setActiveTab] = useState<GuideTab>(defaultTab);
  const [search, setSearch] = useState("");

  const modules = MODULES_BY_ROLE[activeTab].filter((m) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.title.toLowerCase().includes(q) ||
      m.purpose.toLowerCase().includes(q) ||
      m.steps.some((s) => s.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-8 pb-12 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold text-primary">
            📚 Manuel Officiel · {shopName}
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-950 mt-2">
            Guide d&apos;Utilisation & Tutoriel par Rôle
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Découvrez à quoi sert chaque module et comment l&apos;utiliser étape par étape selon votre rôle.
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Filtrer un module (ex: caisse, stock, promo)…"
          className="w-full md:w-72 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium focus:border-slate-900 focus:outline-none"
        />
      </div>

      {/* Role Selector Tabs */}
      {visibleTabs.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
                activeTab === tab.id
                  ? "border-slate-950 bg-slate-950 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  activeTab === tab.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {tab.badge}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Tutorial Cards */}
      <div className="grid gap-5 lg:grid-cols-2">
        {modules.map((mod) => (
          <section
            key={mod.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl">
                    {mod.icon}
                  </div>
                  <h2 className="font-heading text-base font-extrabold text-slate-950">
                    {mod.title}
                  </h2>
                </div>
                <Link
                  href={mod.href}
                  className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-900 hover:text-white transition"
                >
                  Ouvrir →
                </Link>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  À quoi ça sert
                </span>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{mod.purpose}</p>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Comment l&apos;utiliser
                </span>
                <ol className="space-y-1.5 text-xs text-slate-700">
                  {mod.steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-[11px] text-amber-900">
              <strong>💡 Astuce :</strong> {mod.tip}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
