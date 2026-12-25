import { KeepTogether, Letter, Letterhead, PageNumber } from "@standardletter/react";

type PastDueNoticeProps = {
  readonly invoice: string;
  readonly amount: number;
};

const usd = (amount: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);

const PastDueNotice = ({ invoice, amount }: PastDueNoticeProps) => (
  <Letter>
    <Letterhead />
    <h1 className="text-base font-bold">Invoice {invoice} is past due</h1>
    <p>
      We have not received your payment for water service in November. If you mailed it in the last
      few days, please disregard this notice.
    </p>
    <div className="my-6 flex justify-between border-y py-3 font-bold">
      <span>Amount due</span>
      <span>{usd(amount)}</span>
    </div>
    <p>To arrange a payment plan, write to us by January 25.</p>
    <KeepTogether className="mt-8">
      <p>Sincerely,</p>
      <p className="mt-10">Accounts Office</p>
    </KeepTogether>
    <PageNumber />
  </Letter>
);

PastDueNotice.PreviewProps = { invoice: "1042", amount: 86.4 } satisfies PastDueNoticeProps;

export default PastDueNotice;
