import "server-only";
import { notice } from "./notices";
import { billingNote, payerDetails } from "./record-order";
import { getStripe } from "./stripe";
import { getWriteClient } from "@/sanity/lib/write";

/*
 * An order that was paid for but has no name, or nowhere to send it. The checkout puts the
 * customer's details on every payment before it is confirmed, so this should not happen; when it
 * has, the payment itself is asked what it knows about the payer (a wallet's or the card's name,
 * phone and billing address) and that is put where the order has nothing. Nobody has to press
 * anything: the shop's housekeeping (sweep.ts) does it within minutes of the order arriving.
 *
 * What an order already holds is never written over, and each order is asked about once: the
 * answer, found or not, is stamped on it (`payerCheckedAt`). A billing address is marked as one,
 * since it is not always where to send.
 */
type Lacking = { _id: string; orderNumber?: string; stripePaymentIntentId: string; customer?: { name?: string; email?: string; phone?: string; address?: string } };

export async function fillOrdersFromPayments(limit = 5): Promise<{ looked: number; filled: number; failed: number }> {
  const client = getWriteClient();
  const result = { looked: 0, filled: 0, failed: 0 };
  const lacking = await client.fetch<Lacking[]>(
    `*[_type == "order" && defined(stripePaymentIntentId) && !defined(payerCheckedAt) && !defined(manual) && demo != true
        && (!defined(customer.name) || customer.name == "" || !defined(customer.address) || customer.address == "")]
      | order(orderedAt desc)[0...$limit]{ _id, orderNumber, stripePaymentIntentId, customer }`,
    { limit },
  );
  for (const o of lacking) {
    result.looked++;
    let payer: ReturnType<typeof payerDetails>;
    try {
      payer = payerDetails(await getStripe().paymentIntents.retrieve(o.stripePaymentIntentId, { expand: ["payment_method", "latest_charge"] }));
    } catch (err) {
      // Not stamped: asked again at the next sweep.
      result.failed++;
      console.error(`[orders] the payer of ${o.orderNumber ?? o._id} could not be read from Stripe`, err);
      continue;
    }
    const has = (v?: string) => Boolean(v?.trim());
    const set: Record<string, string> = { payerCheckedAt: new Date().toISOString() };
    const found: string[] = [];
    const take = (field: "name" | "phone" | "email" | "address", value: string | undefined, called: string) => {
      if (has(o.customer?.[field]) || !value) return;
      set[`customer.${field}`] = field === "address" ? billingNote(value) : value;
      found.push(called);
    };
    take("name", payer.name, "the name");
    take("phone", payer.phone, "a phone number");
    take("email", payer.email, "the email address");
    take("address", payer.address, "a billing address");
    await client.patch(o._id).setIfMissing({ customer: {} }).set(set).commit();
    if (found.length) result.filled++;
    const email = o.customer?.email || payer.email;
    await notice({
      kind: found.includes("a billing address") ? "warning" : "error",
      source: "orders",
      title: found.length ? `${o.orderNumber ?? "An order"}: ${found.join(", ")} taken from the payment` : `${o.orderNumber ?? "An order"} has no name or address, and the payment holds none either`,
      detail: found.includes("a billing address")
        ? `The order arrived without the customer's details, so they were taken from the payment. The address is the payer's billing address: check with ${email || "the customer"} that it is where to send.`
        : `Write to ${email || "the customer"} and ask for the name and delivery address, then fill them in on the order.`,
      href: `/admin/orders/${o._id}`,
      dedupeKey: `payer:${o._id}`,
    });
  }
  return result;
}
