// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { verifyEmail, type VerifyEmailProps } from "../src/templates/verify-email.js";
import { angleTheme } from "../src/theme.js";

export default function VerifyEmail(props: VerifyEmailProps) {
  return <verifyEmail.Email {...props} theme={angleTheme} />;
}

VerifyEmail.PreviewProps = verifyEmail.sample;
