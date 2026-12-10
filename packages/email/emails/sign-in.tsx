// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { signIn, type SignInProps } from "../src/templates/sign-in.js";
import { angleTheme } from "../src/theme.js";

export default function SignIn(props: SignInProps) {
  return <signIn.Email {...props} theme={angleTheme} />;
}

SignIn.PreviewProps = signIn.sample;
