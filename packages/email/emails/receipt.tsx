// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { receipt, type ReceiptProps } from "../src/templates/receipt.js";
import { angleTheme } from "../src/theme.js";

export default function Receipt(props: ReceiptProps) {
  return <receipt.Email {...props} theme={angleTheme} />;
}

Receipt.PreviewProps = receipt.sample;
