import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, ArrowLeft } from 'lucide-react';

export default function Breadcrumb({ items }) {
    const navigate = useNavigate();

    // Find the first item with a link for the back button
    const backLink = items.find(item => item.link)?.link;

    return (
        <nav className="breadcrumb">
            <div className="flex items-center gap-2">
                {/* Back Arrow Button */}
                {backLink && (
                    <button
                        onClick={() => navigate(backLink)}
                        className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-800 transition-all duration-200 mr-2"
                        title="Go back"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span className="text-[10px] font-medium mt-0.5">Back</span>
                    </button>
                )}
                {items.map((item, index) => (
                    <div key={index} className="flex items-center gap-2">
                        {index > 0 && <ChevronRight className="w-4 h-4 text-gray-400" />}
                        {item.link ? (
                            <Link to={item.link} className="hover:text-gray-700 transition-colors">
                                {item.label}
                            </Link>
                        ) : (
                            <span className="text-gray-700 font-medium">{item.label}</span>
                        )}
                    </div>
                ))}
            </div>
        </nav>
    );
}
