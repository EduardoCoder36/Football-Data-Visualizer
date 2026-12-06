import { redirect } from 'next/navigation';

export default function LegacyPredictionsRedirectPage() {
  redirect('/v2');
}
