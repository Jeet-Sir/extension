import { useState } from 'react';
import { RefreshCw, Download, FileImage, FileText, Presentation, ArrowRight } from 'lucide-react';
import Breadcrumb from '../../components/Breadcrumb';
import FileUpload from '../../components/FileUpload';
import ProgressIndicator from '../../components/ProgressIndicator';
import { convertFile } from '../../services/FileEditingAPI';
import { FILE_EDIT_API_URL } from '../../config';

export default function Convert() {
    const [file, setFile] = useState(null);
    const [conversionType, setConversionType] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    const conversions = [
        { id: 'jpg-to-pdf', label: 'JPG to PDF', icon: FileImage, color: 'bg-orange-500' },
        { id: 'jpg-to-png', label: 'JPG to PNG', icon: FileImage, color: 'bg-orange-500' },
        { id: 'png-to-jpg', label: 'PNG to JPG', icon: FileImage, color: 'bg-green-500' },
        { id: 'pdf-to-jpg', label: 'PDF to JPG', icon: FileText, color: 'bg-red-700' },
        { id: 'ppt-to-pdf', label: 'PPT to PDF', icon: Presentation, color: 'bg-blue-600' },
        { id: 'word-to-pdf', label: 'Word to PDF', icon: FileText, color: 'bg-blue-600' },
    ];

    const acceptedTypes = [
        'image/jpeg',
        'image/png',
        'application/pdf',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];

    const handleConvert = async () => {
        if (!file || !conversionType) {
            setError('Please select a file and conversion type');
            return;
        }

        setLoading(true);
        setError(null);
        setResult(null);

        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('conversionType', conversionType);

            const response = await convertFile(formData);
            setResult(response);
        } catch (err) {
            setError(err.response?.data?.error || 'Conversion failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const downloadFile = () => {
        if (result?.downloadUrl) {
            const link = document.createElement('a');

            let fullUrl = result.downloadUrl;
            if (!fullUrl.startsWith('http')) {
                const relativePath = fullUrl.startsWith('/api/') ? fullUrl.substring(4) : fullUrl;
                const baseUrl = FILE_EDIT_API_URL.replace(/\/$/, '');
                fullUrl = `${baseUrl}${relativePath}`;
            }

            link.href = fullUrl;
            link.download = result.filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    return (
        <div className="max-w-4xl mx-auto pb-10">
            <Breadcrumb items={[
                { label: 'File Editing', link: '/file-editing' },
                { label: 'File Conversion' }
            ]} />

            <h1 className="page-title mb-6">Convert File</h1>

            {/* Conversion Flow Visual */}
            <div className="flex items-center justify-center gap-3 mb-6">
                <div className="flex items-center gap-2 bg-orange-100 p-3 rounded-xl">
                    <FileImage className="w-6 h-6 text-orange-700" />
                    <span className="text-sm font-medium text-orange-800">JPG</span>
                </div>
                <ArrowRight className="w-5 h-5 text-gray-400" />
                <div className="flex items-center gap-2 bg-red-100 p-3 rounded-xl">
                    <Presentation className="w-6 h-6 text-red-700" />
                    <span className="text-sm font-medium text-red-800">PPT</span>
                </div>
                <ArrowRight className="w-5 h-5 text-gray-400" />
                <div className="flex items-center gap-2 bg-blue-100 p-3 rounded-xl">
                    <FileText className="w-6 h-6 text-blue-700" />
                    <span className="text-sm font-medium text-blue-800">DOC</span>
                </div>
                <ArrowRight className="w-5 h-5 text-gray-400" />
                <div className="flex items-center gap-2 bg-red-200 p-3 rounded-xl">
                    <FileText className="w-6 h-6 text-red-800" />
                    <span className="text-sm font-medium text-red-900">PDF</span>
                </div>
            </div>

            <p className="text-gray-600 text-center mb-8">
                Convert JPG, PPT, or Word documents to PDF, or convert PDF to JPG or PNG for form submission requirements.
            </p>

            <div className="card">
                <div className="mb-6">
                    <label className="section-title block">Upload file to convert</label>
                    <FileUpload
                        onFileSelect={setFile}
                        acceptedTypes={acceptedTypes}
                        maxSizeMB={50}
                    />
                </div>

                {file && (
                    <>
                        <div className="mb-6">
                            <label className="section-title block mb-4">Convert to</label>
                            <div className="grid grid-cols-2 gap-3">
                                {conversions.map((conv) => {
                                    const Icon = conv.icon;
                                    return (
                                        <button
                                            key={conv.id}
                                            onClick={() => setConversionType(conv.id)}
                                            className={`
                        p-4 rounded-xl border-2 transition-all duration-200 text-left
                        flex items-center gap-3
                        ${conversionType === conv.id
                                                    ? 'border-primary-500 bg-primary-50'
                                                    : 'border-gray-200 hover:border-primary-300 hover:bg-gray-50'
                                                }
                      `}
                                        >
                                            <div className={`${conv.color} p-2 rounded-lg`}>
                                                <Icon className="w-5 h-5 text-white" />
                                            </div>
                                            <span className="font-semibold text-gray-900">{conv.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {error && (
                            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                                <p className="text-sm text-red-700">{error}</p>
                            </div>
                        )}

                        {loading ? (
                            <ProgressIndicator message="Converting file..." />
                        ) : (
                            <button
                                onClick={handleConvert}
                                disabled={!file || !conversionType}
                                className="btn-primary w-full bg-purple-600 hover:bg-purple-700"
                            >
                                Convert
                            </button>
                        )}
                    </>
                )}
            </div>

            {result && (
                <div className="card mt-6 text-center">
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Download className="w-8 h-8 text-green-600" />
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">
                        Conversion Complete!
                    </h3>
                    <p className="text-gray-600 mb-6">
                        File converted successfully
                    </p>
                    <div className="flex gap-4 justify-center">
                        <button onClick={downloadFile} className="btn-primary">
                            <Download className="w-5 h-5" />
                            Download File
                        </button>
                        <button
                            onClick={() => {
                                setResult(null);
                                setFile(null);
                                setConversionType('');
                            }}
                            className="btn-secondary"
                        >
                            Convert Another File
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
