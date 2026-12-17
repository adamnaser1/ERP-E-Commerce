import type {
  NotificationEvent,
  OrderNotificationPayload,
  LowStockNotificationPayload,
  PaymentFailedNotificationPayload,
} from "../types";

interface FormattedTemplate {
  subject: string;
  html: string;
  text: string;
}

function formatMillimes(millimes: number): string {
  return `${(millimes / 1000).toFixed(3)} TND`;
}

export function renderNotificationTemplate(
  event: NotificationEvent,
  payload: any,
  shopName: string = "Boutique"
): FormattedTemplate {
  const locale: "fr" | "ar" | "en" = payload.locale || "fr";

  switch (event) {
    case "order_created":
      return renderOrderCreated(payload as OrderNotificationPayload, shopName, locale);
    case "order_confirmed":
      return renderOrderStatus(payload as OrderNotificationPayload, shopName, locale, "confirmed");
    case "order_shipped":
      return renderOrderStatus(payload as OrderNotificationPayload, shopName, locale, "shipped");
    case "order_delivered":
      return renderOrderStatus(payload as OrderNotificationPayload, shopName, locale, "delivered");
    case "order_cancelled":
      return renderOrderCancelled(payload as OrderNotificationPayload, shopName, locale);
    case "low_stock":
      return renderLowStock(payload as LowStockNotificationPayload, shopName);
    case "payment_failed":
      return renderPaymentFailed(payload as PaymentFailedNotificationPayload, shopName);
    default:
      return {
        subject: `[${shopName}] Notification`,
        html: `<p>Notification ${event}</p>`,
        text: `Notification ${event}`,
      };
  }
}

function wrapHtml(content: string, isRtl: boolean = false): string {
  return `<!DOCTYPE html>
<html lang="${isRtl ? "ar" : "fr"}" dir="${isRtl ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Notification</title>
  <style>
    body { margin: 0; padding: 0; background-color: #f7f7f7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #111; }
    .container { max-width: 580px; margin: 30px auto; background: #ffffff; border: 1px solid #e5e5e5; border-radius: 4px; overflow: hidden; }
    .header { background: #000000; padding: 24px; text-align: center; }
    .header h1 { margin: 0; color: #ffffff; font-size: 16px; font-weight: 800; letter-spacing: 3px; text-transform: uppercase; }
    .body { padding: 32px 28px; line-height: 1.6; font-size: 14px; }
    .card { background: #fafafa; border: 1px solid #eeeeee; padding: 18px; margin: 20px 0; border-radius: 4px; }
    .cta-btn { display: inline-block; background: #000000; color: #ffffff !important; padding: 12px 24px; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; margin-top: 15px; border-radius: 2px; }
    .footer { padding: 20px 28px; background: #fbfbfb; border-top: 1px solid #eeeeee; font-size: 11px; color: #777; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    ${content}
  </div>
</body>
</html>`;
}

function renderOrderCreated(
  p: OrderNotificationPayload,
  shopName: string,
  locale: "fr" | "ar" | "en"
): FormattedTemplate {
  const isRtl = locale === "ar";
  const total = formatMillimes(p.totalMillimes);

  if (locale === "ar") {
    const subject = `[${shopName}] تأكيد طلبكم رقم #${p.orderNumber}`;
    const text = `مرحباً ${p.customerName}،\nشكراً لطلبكم من ${shopName}.\nرقم الطلب: #${p.orderNumber}\nالمبلغ الإجمالي: ${total}\nتتبع الطلب: ${p.trackingUrl || ""}`;
    const html = wrapHtml(`
      <div class="header"><h1>${shopName}</h1></div>
      <div class="body">
        <h2 style="margin-top:0;font-size:18px;">شكراً لتسوقكم معنا</h2>
        <p>مرحباً <strong>${p.customerName}</strong>، لقد تم استلام طلبكم بنجاح وهو قيد المعالجة.</p>
        <div class="card">
          <p style="margin:4px 0;"><strong>رقم الطلب:</strong> #${p.orderNumber}</p>
          <p style="margin:4px 0;"><strong>المبلغ الإجمالي:</strong> ${total}</p>
          <p style="margin:4px 0;"><strong>عدد المنتجات:</strong> ${p.itemsCount}</p>
        </div>
        ${p.trackingUrl ? `<p style="text-align:center;"><a href="${p.trackingUrl}" class="cta-btn">تتبع حالة طلبي</a></p>` : ""}
      </div>
      <div class="footer">${shopName} &bull; تونس</div>
    `, isRtl);
    return { subject, html, text };
  }

  if (locale === "en") {
    const subject = `[${shopName}] Order Confirmation #${p.orderNumber}`;
    const text = `Hello ${p.customerName},\nThank you for your order with ${shopName}.\nOrder #${p.orderNumber}\nTotal: ${total}\nTrack: ${p.trackingUrl || ""}`;
    const html = wrapHtml(`
      <div class="header"><h1>${shopName}</h1></div>
      <div class="body">
        <h2 style="margin-top:0;font-size:18px;">Thank you for your order</h2>
        <p>Hello <strong>${p.customerName}</strong>, we have received your order and are currently preparing it.</p>
        <div class="card">
          <p style="margin:4px 0;"><strong>Order Number:</strong> #${p.orderNumber}</p>
          <p style="margin:4px 0;"><strong>Total Amount:</strong> ${total}</p>
          <p style="margin:4px 0;"><strong>Items count:</strong> ${p.itemsCount}</p>
        </div>
        ${p.trackingUrl ? `<p style="text-align:center;"><a href="${p.trackingUrl}" class="cta-btn">Track My Order</a></p>` : ""}
      </div>
      <div class="footer">${shopName} &bull; Tunisia</div>
    `);
    return { subject, html, text };
  }

  // French (default)
  const subject = `[${shopName}] Confirmation de votre commande #${p.orderNumber}`;
  const text = `Bonjour ${p.customerName},\nMerci pour votre commande chez ${shopName}.\nNuméro: #${p.orderNumber}\nTotal: ${total}\nSuivi: ${p.trackingUrl || ""}`;
  const html = wrapHtml(`
    <div class="header"><h1>${shopName}</h1></div>
    <div class="body">
      <h2 style="margin-top:0;font-size:18px;">Merci pour votre commande</h2>
      <p>Bonjour <strong>${p.customerName}</strong>, nous avons bien reçu votre commande et nous la préparons avec soin.</p>
      <div class="card">
        <p style="margin:4px 0;"><strong>Commande :</strong> #${p.orderNumber}</p>
        <p style="margin:4px 0;"><strong>Montant total :</strong> ${total}</p>
        <p style="margin:4px 0;"><strong>Articles :</strong> ${p.itemsCount}</p>
      </div>
      ${p.trackingUrl ? `<p style="text-align:center;"><a href="${p.trackingUrl}" class="cta-btn">Suivre ma commande</a></p>` : ""}
    </div>
    <div class="footer">${shopName} &bull; Tunisie</div>
  `);
  return { subject, html, text };
}

function renderOrderStatus(
  p: OrderNotificationPayload,
  shopName: string,
  locale: "fr" | "ar" | "en",
  status: "confirmed" | "shipped" | "delivered"
): FormattedTemplate {
  const isRtl = locale === "ar";
  const statusLabels = {
    fr: {
      confirmed: "a été confirmée et est en cours de préparation",
      shipped: "a été expédiée et est en route vers chez vous",
      delivered: "a été livrée. Nous espérons qu'elle vous plaira !",
    },
    en: {
      confirmed: "has been confirmed and is being prepared",
      shipped: "has been dispatched and is on its way",
      delivered: "has been delivered. We hope you love it!",
    },
    ar: {
      confirmed: "تم تأكيدها وهي قيد التجهيز",
      shipped: "تم شحنها وهي في الطريق إليكم",
      delivered: "تم تسليمها بنجاح. شكراً لثقتكم بنا!",
    },
  };

  const statusTitles = {
    fr: {
      confirmed: `Commande #${p.orderNumber} confirmée`,
      shipped: `Commande #${p.orderNumber} expédiée`,
      delivered: `Commande #${p.orderNumber} livrée`,
    },
    en: {
      confirmed: `Order #${p.orderNumber} Confirmed`,
      shipped: `Order #${p.orderNumber} Shipped`,
      delivered: `Order #${p.orderNumber} Delivered`,
    },
    ar: {
      confirmed: `طلبكم #${p.orderNumber} مؤكد`,
      shipped: `طلبكم #${p.orderNumber} في الطريق إليكم`,
      delivered: `تم تسليم طلبكم #${p.orderNumber}`,
    },
  };

  const title = statusTitles[locale][status];
  const desc = statusLabels[locale][status];
  const subject = `[${shopName}] ${title}`;
  const text = `${title}\n\nBonjour ${p.customerName},\nVotre commande #${p.orderNumber} ${desc}.\nSuivi: ${p.trackingUrl || ""}`;

  const html = wrapHtml(`
    <div class="header"><h1>${shopName}</h1></div>
    <div class="body">
      <h2 style="margin-top:0;font-size:18px;">${title}</h2>
      <p>Bonjour <strong>${p.customerName}</strong>,</p>
      <p>Votre commande #${p.orderNumber} <strong>${desc}</strong>.</p>
      ${p.trackingUrl ? `<p style="text-align:center;"><a href="${p.trackingUrl}" class="cta-btn">Suivre l'acheminement</a></p>` : ""}
    </div>
    <div class="footer">${shopName} &bull; Tunisie</div>
  `, isRtl);

  return { subject, html, text };
}

function renderOrderCancelled(
  p: OrderNotificationPayload,
  shopName: string,
  locale: "fr" | "ar" | "en"
): FormattedTemplate {
  const isRtl = locale === "ar";
  const subject = `[${shopName}] Annulation de la commande #${p.orderNumber}`;
  const reasonText = p.cancelReason ? `Motif : ${p.cancelReason}` : "";
  const text = `Bonjour ${p.customerName},\nVotre commande #${p.orderNumber} a été annulée. ${reasonText}`;

  const html = wrapHtml(`
    <div class="header"><h1>${shopName}</h1></div>
    <div class="body">
      <h2 style="margin-top:0;font-size:18px;color:#c00;">Commande Annulée</h2>
      <p>Bonjour <strong>${p.customerName}</strong>,</p>
      <p>Nous vous informons que votre commande #${p.orderNumber} a été annulée.</p>
      ${p.cancelReason ? `<div class="card"><p style="margin:0;"><strong>Motif :</strong> ${p.cancelReason}</p></div>` : ""}
      <p>Si vous avez des questions, notre équipe reste à votre entière disposition.</p>
    </div>
    <div class="footer">${shopName} &bull; Tunisie</div>
  `, isRtl);

  return { subject, html, text };
}

function renderLowStock(p: LowStockNotificationPayload, shopName: string): FormattedTemplate {
  const subject = `[ALERTE STOCK] ${shopName} — Produit "${p.productName}" presque épuisé`;
  const text = `Alerte stock bas pour ${p.productName} (SKU: ${p.sku || "N/A"}).\nStock restant : ${p.currentStock} (seuil : ${p.threshold}).`;
  const html = wrapHtml(`
    <div class="header"><h1>${shopName}</h1></div>
    <div class="body">
      <h2 style="margin-top:0;font-size:18px;color:#e67e22;">Alerte Stock Faible</h2>
      <p>Le stock de l'article suivant a atteint le seuil d'alerte :</p>
      <div class="card">
        <p style="margin:4px 0;"><strong>Article :</strong> ${p.productName}</p>
        ${p.sku ? `<p style="margin:4px 0;"><strong>SKU :</strong> ${p.sku}</p>` : ""}
        <p style="margin:4px 0;"><strong>Stock restant :</strong> <span style="color:#d35400;font-weight:bold;">${p.currentStock} unités</span></p>
        <p style="margin:4px 0;"><strong>Seuil configuré :</strong> ${p.threshold} unités</p>
      </div>
      <p>Veuillez réapprovisionner cet article depuis votre panneau d'administration.</p>
    </div>
    <div class="footer">${shopName} &bull; Console d'administration</div>
  `);
  return { subject, html, text };
}

function renderPaymentFailed(p: PaymentFailedNotificationPayload, shopName: string): FormattedTemplate {
  const subject = `[ALERTE PAIEMENT] ${shopName} — Échec de paiement sur la commande #${p.orderNumber}`;
  const amount = formatMillimes(p.amountMillimes);
  const text = `Échec de paiement sur la commande #${p.orderNumber} (${amount}) par ${p.customerName}.\nRaison : ${p.reason || "Non spécifiée"}`;
  const html = wrapHtml(`
    <div class="header"><h1>${shopName}</h1></div>
    <div class="body">
      <h2 style="margin-top:0;font-size:18px;color:#c0392b;">Échec de Paiement en Ligne</h2>
      <div class="card">
        <p style="margin:4px 0;"><strong>Commande :</strong> #${p.orderNumber}</p>
        <p style="margin:4px 0;"><strong>Client :</strong> ${p.customerName}</p>
        <p style="margin:4px 0;"><strong>Montant :</strong> ${amount}</p>
        ${p.reason ? `<p style="margin:4px 0;"><strong>Détail :</strong> ${p.reason}</p>` : ""}
      </div>
    </div>
    <div class="footer">${shopName} &bull; Console d'administration</div>
  `);
  return { subject, html, text };
}
