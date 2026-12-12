import { BuyerConnect } from "../../../src/buyer-connect";
import { Mark } from "../../../src/mark";

export default function BuyerConnection() {
  return <div className="page narrow-page">
    <section className="panel centered-card">
      <Mark size={46} />
      <h1>Connect to VELPORT</h1>
      <p className="lede">Choose your Adena account on Onyx. You’ll return to the widget to enter an amount and review your purchase. Connecting won’t send tokens.</p>
      <BuyerConnect popup />
    </section>
  </div>;
}
