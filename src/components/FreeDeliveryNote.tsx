"use client";
import { useEffect, useState } from "react";
import { useCart } from "./CartProvider";
import { freeDeliveryOffer, offerActive } from "@/lib/site";

/** Shows the free delivery offer while it runs, and how many more items the cart needs. Hidden once it ends. */
export default function FreeDeliveryNote({ className = "" }: { className?: string }) {
  const { count, ready } = useCart();
  // Checked in the browser so a cached page never shows an offer that has ended.
  const [on, setOn] = useState(false);
  useEffect(() => setOn(offerActive()), []);
  if (!on || !ready) return null;
  const { minItems, endsLabel } = freeDeliveryOffer;
  const left = minItems - count;
  return (
    <div className={`rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm ${className}`}>
      <p className="font-bold">Weekend offer: free delivery when you buy {minItems} or more items</p>
      <p className="mt-0.5 text-ink-2">
        {left > 0
          ? `${count ? `You have ${count} in your cart. ` : ""}Add ${left} more to get free delivery. `
          : "Your order gets free delivery. "}
        Ends {endsLabel}.
      </p>
    </div>
  );
}
