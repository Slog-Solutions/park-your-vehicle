import { Loader2 } from 'lucide-react';
import LayoutDesigner from './LayoutDesigner';
import SpaceSelect, { useMySpaces } from './SpaceSelect';

export default function LayoutDesignerPage() {
  const { spaces, spaceId, setSpaceId, space, error } = useMySpaces('layoutDesigner:space');
  if (!spaces) return <div className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-teal-600" /></div>;
  if (error || !spaces.length) return <p className="p-8 text-center text-gray-500">{error || 'Register a parking space first, then design its layout here.'}</p>;
  return (
    <div>
      {spaces.length > 1 && (
        <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950">
          <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">Parking space:</span>
          <SpaceSelect spaces={spaces} value={spaceId} onChange={setSpaceId} />
        </div>
      )}
      {spaceId && <LayoutDesigner key={spaceId} spaceId={spaceId} spaceTitle={space?.title} />}
    </div>
  );
}
