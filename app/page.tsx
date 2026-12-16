import type { Metadata } from 'next';
import ChurnRadarApp from '@/components/ChurnRadarApp';

export const metadata: Metadata = {
  title: 'Churn Radar — see who needs attention first',
};

export default function Page() {
  return <ChurnRadarApp />;
}
