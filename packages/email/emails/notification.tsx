// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { notification, type NotificationProps } from "../src/templates/notification.js";
import { angleTheme } from "../src/theme.js";

export default function Notification(props: NotificationProps) {
  return <notification.Email {...props} theme={angleTheme} />;
}

Notification.PreviewProps = notification.sample;
