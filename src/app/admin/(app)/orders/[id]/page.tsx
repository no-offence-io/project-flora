import { notFound } from "next/navigation";
import { variantLabel } from "@/lib/variant";
import { saveOrder, sendShippingEmail } from "../../actions";
import { refundVippsOrder, resendConfirmation, saveCustomerDetails } from "../actions";
import { Button, Card, Heading, Input, Labelled, Muted, Row, Select, StatusPill, Subheading, Tag, Textarea, TextLink } from "@/components/admin/ui";
import { adminClient, kr } from "@/lib/admin/sanity";
import { CARRIERS, cleanCarrier, DEFAULT_CARRIER, NO_CARRIER } from "@/lib/carriers";
import { emailConfigured } from "@/lib/notify";
import { COUNTS_AS_SALE, ORDER_STATUSES, paidWith, STATUS_LABEL } from "@/lib/order-status";
import { requireAdmin } from "@/lib/admin/session";
import SafeForm from "@/components/admin/safe-form";

type Order = {
  _id: string;
  orderNumber?: string;
  status?: string;
  trackingNumber?: string;
  /** Who carries it (lib/carriers.ts); chosen when it is sent. */
  carrier?: string;
  internalNote?: string;
  orderedAt?: string;
  language?: string;
  confirmationSentAt?: string;
  shippingEmailSentAt?: string;
  customer?: { name?: string; email?: string; phone?: string; address?: string; note?: string };
  items?: { _key: string; name?: string; quantity?: number; unitPriceOre?: number; size?: string; colour?: string; measurements?: { _key: string; label?: string; value?: string }[] }[];
  subtotalOre?: number;
  discountCode?: string;
  discountOre?: number;
  shippingOre?: number;
  vatIncludedOre?: number;
  totalOre?: number;
  stripePaymentIntentId?: string;
  /** When the payment was asked what it knows about the payer, for an order that came without the customer's details. */
  payerCheckedAt?: string;
  vippsReference?: string;
  manual?: string;
  paymentProvider?: string;
  paymentCard?: { brand?: string; last4?: string };
  origin?: { label?: string; device?: string; pageViews?: number; landing?: string; referrer?: string; campaign?: string };
};

const HINT: Record<string, string> = { paid: "to be made", shipped: "on its way", delivered: "arrived" };

/** The email asking a customer where to send an order that arrived without an address, in the language they shopped in. */
const ASK = {
  en: {
    subject: (n: string) => `Your Flöra order ${n}: where should we send it?`,
    body: (n: string) => `Hi,\n\nThank you for your order ${n} at Flöra. Your payment came through, but your delivery details did not reach us.\n\nCould you reply with:\n- your full name\n- the delivery address (street, postcode, city, country)\n- a phone number for the courier\n\nThen we will get it on its way.\n\nThank you,\nFlöra`,
  },
  no: {
    subject: (n: string) => `Flöra-bestillingen din ${n}: hvor skal vi sende den?`,
    body: (n: string) => `Hei,\n\nTakk for bestillingen ${n} hos Flöra. Betalingen gikk gjennom, men leveringsopplysningene dine kom ikke frem til oss.\n\nKan du svare med:\n- fullt navn\n- leveringsadresse (gate, postnummer, sted, land)\n- et telefonnummer til budet\n\nSå sender vi den med en gang.\n\nTakk,\nFlöra`,
  },
};

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("nb-NO", { dateStyle: "short", timeStyle: "short" }) : "");

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; sent?: string; confirmed?: string; refunded?: string; error?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { saved, sent, confirmed, refunded, error } = await searchParams;
  const [o, lastCarrier] = await Promise.all([
    adminClient().fetch<Order | null>(`*[_type == "order" && _id == $id][0]`, { id }),
    // What the last parcel went with: the likeliest for this one too.
    adminClient().fetch<string | null>(`*[_type == "order" && defined(carrier) && carrier != ""] | order(_updatedAt desc)[0].carrier`),
  ]);
  if (!o) notFound();
  const carrier = cleanCarrier(o.carrier) || cleanCarrier(lastCarrier) || DEFAULT_CARRIER;
  const mailReady = emailConfigured();
  const email = o.customer?.email?.toLowerCase();
  const history = email
    ? await adminClient().fetch<{ status?: string; totalOre?: number }[]>(`*[_type == "order" && lower(customer.email) == $email]{ status, totalOre }`, { email })
    : [];
  const sales = history.filter((h) => COUNTS_AS_SALE.includes((h.status ?? "paid") as never));
  const revenue = sales.reduce((s, h) => s + (h.totalOre ?? 0), 0);
  // A paid order nobody can send: no name, or nowhere to send it.
  const incomplete = !o.manual && (!o.customer?.name?.trim() || !o.customer?.address?.trim());
  const ask = o.customer?.email ? `mailto:${o.customer.email}?subject=${encodeURIComponent(ASK[o.language === "no" ? "no" : "en"].subject(o.orderNumber ?? ""))}&body=${encodeURIComponent(ASK[o.language === "no" ? "no" : "en"].body(o.orderNumber ?? ""))}` : null;

  return (
    <>
      <div className="flex flex-col gap-[12px]">
        <TextLink href="/admin/orders">← Orders</TextLink>
        <div className="flex flex-wrap items-center gap-[12px]">
          <Heading>{o.orderNumber}</Heading>
          <StatusPill status={o.status} />
          {o.manual === "pr" && <Tag tone="muted">PR / gift</Tag>}
          {o.manual === "sale" && <Tag tone="muted">added by hand</Tag>}
          {o.manual === "import" && <Tag tone="muted">from Stripe, not this shop</Tag>}
        </div>
        <Muted>
          {o.orderedAt ? new Date(o.orderedAt).toLocaleString("nb-NO", { dateStyle: "long", timeStyle: "short" }) : ""}
          {o.language ? ` · customer reads ${o.language === "no" ? "Norsk" : "English"}` : ""}
        </Muted>
        {saved && <Muted>Saved.</Muted>}
        {sent && <Muted>Shipping email sent to {o.customer?.email}.</Muted>}
        {confirmed && <Muted>Confirmation email sent to {o.customer?.email}.</Muted>}
        {refunded && <Muted>Refunded in full through Vipps. The customer has the money back within a few days.</Muted>}
        {error && (
          <p className="m-0 font-gotham text-paragraph text-[#b00020]" role="alert">
            {error}
          </p>
        )}
      </div>

      {o.customer?.note && (
        <section className="flex flex-col gap-[12px] border-2 border-black p-[24px] font-gotham text-black">
          <span className="text-[11px] uppercase tracking-[0.2em]">{o.manual ? "Note" : "Note from the customer"}</span>
          <p className="m-0 whitespace-pre-wrap text-[18px] leading-[1.45] md:text-[20px]">{o.customer.note}</p>
        </section>
      )}

      <div className="grid gap-[42px] md:grid-cols-2">
        <div className="flex flex-col gap-[42px]">
          <Card>
            <Subheading>Items</Subheading>
            <div className="h-px w-full bg-black/25" />
            <div className="flex flex-col gap-[12px]">
              {(o.items ?? []).map((it) => (
                <Row key={it._key} className="items-start">
                  <span className="flex min-w-0 flex-1 flex-col gap-[5px]">
                    <span>
                      {it.name}
                      {variantLabel(it) ? ` – ${variantLabel(it)}` : ""} × {it.quantity}
                    </span>
                    {it.measurements && it.measurements.length > 0 && (
                      <span className="flex flex-col gap-[5px] text-[11px] leading-normal">
                        {it.measurements.map((m) => (
                          <span key={m._key}>
                            {m.label}: <span className="text-black/50">{m.value} cm</span>
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span>{kr((it.unitPriceOre ?? 0) * (it.quantity ?? 0))}</span>
                </Row>
              ))}
            </div>
            <dl className="m-0 flex flex-col gap-[12px] bg-[#fafbfc] p-[24px]">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="m-0">{kr(o.subtotalOre)}</dd></div>
              {o.discountOre ? (
                <div className="flex justify-between text-[11px] text-black/50"><dt>Discount {o.discountCode ? `(${o.discountCode})` : ""}</dt><dd className="m-0">−{kr(o.discountOre)}</dd></div>
              ) : null}
              <div className="flex justify-between text-[11px] text-black/50"><dt>Shipping</dt><dd className="m-0">{o.shippingOre ? kr(o.shippingOre) : "Free"}</dd></div>
              <div className="flex justify-between text-[11px] text-black/50"><dt>VAT 25% (included)</dt><dd className="m-0">{kr(o.vatIncludedOre)}</dd></div>
              <div className="h-px w-full bg-black/25" />
              <div className="flex justify-between"><dt>Total</dt><dd className="m-0">{kr(o.totalOre)}</dd></div>
            </dl>
            {o.stripePaymentIntentId && (
              <Muted>
                Refunds are done in Stripe:{" "}
                <a href={`https://dashboard.stripe.com/payments/${o.stripePaymentIntentId}`} target="_blank" rel="noreferrer" className="text-black underline">
                  open this payment
                </a>
              </Muted>
            )}
            {o.vippsReference && o.status !== "refunded" && (
              <SafeForm action={refundVippsOrder} className="flex flex-wrap items-center gap-[12px]">
                <input type="hidden" name="id" value={o._id} />
                <label className="flex items-center gap-[8px] text-[11px] text-black/50">
                  <input type="checkbox" name="sure" className="accent-black" /> I&apos;m sure — refund {kr(o.totalOre)} to the customer through Vipps
                </label>
                <Button type="submit">Refund in Vipps</Button>
              </SafeForm>
            )}
            {o.vippsReference && <Muted>Vipps reference: {o.vippsReference}</Muted>}
          </Card>

          <Card>
            <Subheading>Customer</Subheading>
            <div className="h-px w-full bg-black/25" />
            <ul className="m-0 flex list-none flex-col gap-[5px] p-0 text-[11px] leading-normal">
              <li>
                {email ? (
                  <TextLink href={`/admin/customers/${encodeURIComponent(email)}`}>{o.customer?.name || email}</TextLink>
                ) : (
                  o.customer?.name
                )}
              </li>
              {o.customer?.email && <li><a href={`mailto:${o.customer.email}`} className="text-black/50 underline">{o.customer.email}</a></li>}
              {o.customer?.phone && <li><a href={`tel:${o.customer.phone.replace(/\s/g, "")}`} className="text-black/50 underline">{o.customer.phone}</a></li>}
              <li className="whitespace-pre-line text-black/50">{o.customer?.address?.split(", ").join("\n")}</li>
              <li className="pt-[6px]">Paid with: <span className="text-black/50">{paidWith(o)}</span></li>
            </ul>
            {incomplete && (
              <div className="flex flex-col gap-[12px] border border-[#b00020] p-[12px] text-[11px] leading-normal text-black" role="alert" data-missing-details>
                <span>
                  <strong>This order came in without {!o.customer?.name?.trim() && !o.customer?.address?.trim() ? "the customer\u2019s name and address" : !o.customer?.name?.trim() ? "the customer\u2019s name" : "a delivery address"}.</strong> The payment went through; the details did not come with it.
                </span>
                <span className="text-black/50">
                  {o.payerCheckedAt ? "The payment has been asked: what it knew is on the order, and what is still missing only the customer can say." : o.stripePaymentIntentId ? "The payment is being asked what it knows about the payer; that happens by itself within ten minutes." : "Only the customer can say."}
                </span>
                {ask && (
                  <a href={ask} className="self-start border-[0.5px] border-black px-[10px] py-[6px] text-[11px] text-black transition-colors hover:bg-black hover:text-white">
                    Write to the customer
                  </a>
                )}
                <span className="text-black/50">“Write to the customer” opens an email asking for name, address and phone, ready to send. Fill in the answer below.</span>
              </div>
            )}
            <details className="text-[11px] leading-normal" open={incomplete} data-customer-details>
              <summary className="cursor-pointer text-black/50 underline">{incomplete ? "Fill in the customer\u2019s details" : "Change the customer\u2019s name, phone or address"}</summary>
              <SafeForm action={saveCustomerDetails} className="flex flex-col gap-[12px] pt-[12px]">
                <input type="hidden" name="id" value={o._id} />
                <Labelled label="Name">
                  <Input name="name" defaultValue={o.customer?.name ?? ""} autoComplete="off" />
                </Labelled>
                <Labelled label="Phone">
                  <Input name="phone" defaultValue={o.customer?.phone ?? ""} autoComplete="off" />
                </Labelled>
                <Labelled label="Delivery address" hint="One line for each part: street, postcode and city, country.">
                  <Textarea name="address" rows={4} defaultValue={(o.customer?.address ?? "").split(", ").join("\n")} />
                </Labelled>
                <Button>Save the details</Button>
              </SafeForm>
            </details>
            <ul className="m-0 flex list-none flex-col gap-[5px] p-0 text-[11px] leading-normal text-black/50">
              <li className="flex flex-wrap items-center gap-[8px]">
                <span>Confirmation email: {o.confirmationSentAt ? `sent ${when(o.confirmationSentAt)}` : "not sent"}</span>
                {!o.manual && o.customer?.email && mailReady && (
                  <SafeForm action={resendConfirmation}>
                    <input type="hidden" name="id" value={o._id} />
                    <button className="border-[0.5px] border-black px-[8px] py-[2px] text-[11px] text-black hover:bg-black hover:text-white transition-colors">{o.confirmationSentAt ? "Send again" : "Send now"}</button>
                  </SafeForm>
                )}
              </li>
              <li>Shipping email: {o.shippingEmailSentAt ? `sent ${when(o.shippingEmailSentAt)}` : "not sent"}</li>
            </ul>
          </Card>

          {email && (
            <Card>
              <Subheading>Customer history</Subheading>
              <div className="h-px w-full bg-black/25" />
              <dl className="m-0 grid grid-cols-3 gap-[12px]">
                <div className="flex flex-col gap-[3px]"><dt className="text-[11px] text-black/50">Orders</dt><dd className="m-0">{history.length}</dd></div>
                <div className="flex flex-col gap-[3px]"><dt className="text-[11px] text-black/50">Spent</dt><dd className="m-0">{kr(revenue)}</dd></div>
                <div className="flex flex-col gap-[3px]"><dt className="text-[11px] text-black/50">Average</dt><dd className="m-0">{kr(sales.length ? Math.round(revenue / sales.length) : 0)}</dd></div>
              </dl>
              <TextLink href={`/admin/customers/${encodeURIComponent(email)}`} className="text-[11px]">See all their orders and details →</TextLink>
            </Card>
          )}

          <Card>
            <Subheading>Came from</Subheading>
            <div className="h-px w-full bg-black/25" />
            {o.origin?.label ? (
              <dl className="m-0 grid grid-cols-2 gap-[12px] text-[11px] leading-normal md:grid-cols-3">
                <div className="flex flex-col gap-[3px]"><dt className="text-black/50">Origin</dt><dd className="m-0">{o.origin.label}</dd></div>
                {o.origin.device && <div className="flex flex-col gap-[3px]"><dt className="text-black/50">Device</dt><dd className="m-0">{o.origin.device}</dd></div>}
                {o.origin.pageViews ? <div className="flex flex-col gap-[3px]"><dt className="text-black/50">Pages viewed</dt><dd className="m-0">{o.origin.pageViews}</dd></div> : null}
                {o.origin.landing && <div className="flex flex-col gap-[3px]"><dt className="text-black/50">First page</dt><dd className="m-0 break-all">{o.origin.landing}</dd></div>}
                {o.origin.referrer && <div className="flex flex-col gap-[3px]"><dt className="text-black/50">Referring site</dt><dd className="m-0 break-all">{o.origin.referrer}</dd></div>}
                {o.origin.campaign && <div className="flex flex-col gap-[3px]"><dt className="text-black/50">Campaign</dt><dd className="m-0">{o.origin.campaign}</dd></div>}
              </dl>
            ) : (
              <Muted className="text-[11px]">Not known — this order was placed before the shop started noting it.</Muted>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-[42px]">
          <Card className="scroll-mt-[24px]" id="send">
            <Subheading>Send</Subheading>
            <div className="h-px w-full bg-black/25" />
            <SafeForm action={sendShippingEmail} className="flex flex-col gap-[24px]">
              <input type="hidden" name="id" value={o._id} />
              <Labelled label="Sent with" hint="The email's button leads to this carrier's tracking page.">
                <Select name="carrier" defaultValue={carrier}>
                  {CARRIERS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value={NO_CARRIER}>Another carrier (the number only, no link)</option>
                </Select>
              </Labelled>
              <Labelled label="Tracking number" hint="Paste the number the carrier gave you. Pressing Send marks the order as shipped and emails the customer the number, with a button to track the parcel.">
                <Input name="trackingNumber" defaultValue={o.trackingNumber ?? ""} />
              </Labelled>
              {mailReady ? (
                <Button>{o.shippingEmailSentAt ? "Send again" : "Send"}</Button>
              ) : (
                <Muted>
                  Email isn&apos;t connected yet, so this button can&apos;t send. <TextLink href="/admin/setup">Set it up</TextLink> — one key.
                </Muted>
              )}
            </SafeForm>
          </Card>

          <Card>
            <Subheading>Fulfilment</Subheading>
            <div className="h-px w-full bg-black/25" />
            <SafeForm action={saveOrder} className="flex flex-col gap-[24px]">
              <input type="hidden" name="id" value={o._id} />
              <input type="hidden" name="trackingNumber" value={o.trackingNumber ?? ""} />
              <Labelled label="Status">
                <Select name="status" defaultValue={o.status ?? "paid"}>
                  {ORDER_STATUSES.map((v) => (
                    <option key={v} value={v}>{STATUS_LABEL[v]}{HINT[v] ? ` – ${HINT[v]}` : ""}</option>
                  ))}
                </Select>
              </Labelled>
              <Labelled label="Internal note" hint="Only you see this.">
                <Textarea name="internalNote" defaultValue={o.internalNote ?? ""} rows={3} />
              </Labelled>
              <Button>Save</Button>
            </SafeForm>
          </Card>
        </div>
      </div>
    </>
  );
}
