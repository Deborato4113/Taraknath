// Server-side route: receives the contact form submission and sends a
// real email — including the attached file — via Resend's API.
//
// SETUP (one-time, ~5 minutes):
// 1. Create a free account at https://resend.com
// 2. Go to API Keys → create a new key, copy it
// 3. In your project root, create a file named `.env.local` containing:
//      RESEND_API_KEY=re_your_key_here
// 4. Restart `npm run dev` after adding the key
// 5. If deploying (Vercel, etc.), add RESEND_API_KEY as an environment
//    variable in your hosting provider's project settings too
//
// NOTE ON SENDING ADDRESS: without verifying your own domain on Resend,
// you can only send FROM their shared address (onboarding@resend.dev)
// and only TO the email address you signed up to Resend with. This is
// fine for receiving enquiries at your own inbox. If you later want to
// send to a different address, verify a domain in the Resend dashboard
// (still free) and swap the "from" address below to something like
// "Taraknath Website <contact@yourdomain.com>".

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const TO_EMAIL = "deboratochaudhury2023@gmail.com";
const FROM_EMAIL = "Taraknath Website <onboarding@resend.dev>";

// Mirrors the PRODUCT_CATEGORIES keys in components/ContactSection.tsx —
// duplicated here (rather than imported) because that file also carries
// the full item lists, which this route doesn't need. Just used to turn
// the submitted category key (e.g. "fabrication") into a readable label
// for the email.
const CATEGORY_LABELS: Record<string, string> = {
  shipyard: "Shipyard Products",
  deck: "Deck Machinery",
  bronze: "Bronze Items",
  bearing: "White Metal Lining Bearing and Thrust Pads",
  babbit: "Babbit Lining Bearing and Thrust Pads",
  fabrication: "Fabrication and Machining",
};

// The fields we send to Resend's "send email" API.
interface EmailPayload {
  from: string;
  to: string[];
  reply_to?: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: string }[];
}

// A form field can be text or a file; these ones are always text.
function textField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  if (!RESEND_API_KEY) {
    return Response.json(
      { error: "Server is missing RESEND_API_KEY. See app/api/contact/route.ts for setup steps." },
      { status: 500 }
    );
  }

  try {
    const formData = await request.formData();
    const firstName = textField(formData, "firstName");
    const lastName = textField(formData, "lastName");
    const email = textField(formData, "email");
    const phone = textField(formData, "phone");
    const message = textField(formData, "message");
    const category = textField(formData, "category");
    const product = textField(formData, "product");
    const file = formData.get("attachment"); // a File, or null

    const html = `
      <h2>New enquiry from the Taraknath website</h2>
      <p><strong>Name:</strong> ${escapeHtml(firstName)} ${escapeHtml(lastName)}</p>
      <p><strong>Email:</strong> ${escapeHtml(email)}</p>
      <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
      ${category ? `<p><strong>Category:</strong> ${escapeHtml(CATEGORY_LABELS[category] || category)}</p>` : ""}
      ${product ? `<p><strong>Product:</strong> ${escapeHtml(product)}</p>` : ""}
      <p><strong>Message:</strong><br>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
    `;

    const payload: EmailPayload = {
      from: FROM_EMAIL,
      to: [TO_EMAIL],
      reply_to: email || undefined,
      subject: `New enquiry from ${firstName} ${lastName} — Taraknath website`,
      html,
    };

    // Attach the file (if any) as a real, downloadable email attachment
    if (file && typeof file === "object" && "arrayBuffer" in file) {
      const buffer = Buffer.from(await file.arrayBuffer());
      payload.attachments = [
        {
          filename: file.name || "attachment",
          content: buffer.toString("base64"),
        },
      ];
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("Resend error:", errText);
      return Response.json({ error: "Failed to send email" }, { status: 502 });
    }

    return Response.json({ success: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Unexpected server error" }, { status: 500 });
  }
}

function escapeHtml(str: string) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
