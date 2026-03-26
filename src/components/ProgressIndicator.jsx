import { Loader2 } from 'lucide-react';

export default function ProgressIndicator({ message = 'Processing...' }) {
    return (
        <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="w-12 h-12 text-primary-600 animate-spin mb-4" />
            <p className="text-gray-600 font-medium">{message}</p>
            <p className="text-sm text-gray-500 mt-2">Please wait, this may take a moment</p>
        </div>
    );
}
