import { Link } from 'react-router-dom';
import { FileText, FileImage, Video, Presentation, Maximize2 } from 'lucide-react';
import Breadcrumb from '../../components/Breadcrumb';

export default function FileEditingDashboard() {
    const tools = [
        {
            id: 'compress',
            title: 'File Compression',
            description: 'Compress PDF, image or video files to specific dimension for form submission requirements.',
            link: '/file-editing/compress',
            buttonColor: 'bg-accent-yellow hover:bg-yellow-200 text-gray-900',
            fileIcons: [
                { icon: FileText, bg: 'bg-yellow-500', label: null },
                { icon: Video, bg: 'bg-purple-500', label: null },
                { icon: FileImage, bg: 'bg-purple-500', label: null },
            ],
        },
        {
            id: 'convert',
            title: 'File Conversion',
            description: 'Convert JPG, PPT, or Word documents to PDF, or convert PDF to JPG, for form submission requirements.',
            link: '/file-editing/convert',
            buttonColor: 'bg-purple-600 hover:bg-purple-700 text-white',
            fileIcons: [
                { icon: FileImage, bg: 'bg-yellow-500', label: 'JPG' },
                { icon: Presentation, bg: 'bg-blue-500', label: null },
                { icon: FileText, bg: 'bg-blue-500', label: 'DOC' },
            ],
            supportedFormats: ['JPG ↔ PNG', 'PDF ↔ JPG', 'PPT → PDF', 'Word → PDF'],
        },
        {
            id: 'resize',
            title: 'Resize Image',
            description: 'Resize images to specific dimensions according to form requirements.',
            link: '/file-editing/resize',
            buttonColor: 'bg-accent-yellow hover:bg-yellow-200 text-gray-900',
            fileIcons: [
                { icon: Maximize2, bg: 'bg-yellow-500', label: null },
            ],
        },
    ];

    return (
        <div className="w-full max-w-6xl mx-auto pb-10">
            <div className="mb-10 text-center">
                <h1 className="page-title">File Editing Tools</h1>
                <p className="text-gray-600">Modify and prepare your files for specific requirements</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {tools.map((tool) => (
                    <div
                        key={tool.id}
                        className="card group hover:-translate-y-1 transition-all duration-300"
                    >
                        <div className="flex flex-col h-full">
                            {/* Stacked Icon */}
                            <div className="mb-6 flex items-center">
                                {tool.fileIcons.map((item, idx) => {
                                    const Icon = item.icon;
                                    return (
                                        <div
                                            key={idx}
                                            className={`${item.bg} rounded-lg p-3 ${idx > 0 ? '-ml-3' : ''} relative`}
                                            style={{ zIndex: tool.fileIcons.length - idx }}
                                        >
                                            <Icon className="w-6 h-6 text-white" />
                                            {item.label && (
                                                <span className="absolute top-1 left-1 text-[10px] font-bold text-white">
                                                    {item.label}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Title */}
                            <h3 className="text-xl font-bold text-gray-900 mb-3">
                                {tool.title}
                            </h3>

                            {/* Description */}
                            <p className="text-gray-600 mb-6 flex-grow text-sm leading-relaxed">
                                {tool.description}
                            </p>

                            {/* Supported Formats (only for Convert card) */}
                            {tool.supportedFormats && (
                                <div className="mb-4">
                                    <p className="text-xs text-gray-500 mb-2">Supports:</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {tool.supportedFormats.map((format, idx) => (
                                            <span
                                                key={idx}
                                                className="bg-gray-100 text-gray-600 px-2 py-1 rounded text-xs font-medium"
                                            >
                                                {format}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Action Button */}
                            <Link
                                to={tool.link}
                                className={`${tool.buttonColor} px-6 py-3 rounded-xl font-semibold transition-all duration-200 flex items-center justify-center gap-2 shadow-sm hover:shadow-md`}
                            >
                                {tool.id === 'compress' && 'Compress File'}
                                {tool.id === 'convert' && 'Convert File'}
                                {tool.id === 'resize' && 'Resize Image'}
                            </Link>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
