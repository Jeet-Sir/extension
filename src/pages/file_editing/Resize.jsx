import { useState, useEffect } from 'react';
import { Maximize2, Download, Lock } from 'lucide-react';
import Breadcrumb from '../../components/Breadcrumb';
import FileUpload from '../../components/FileUpload';
import ProgressIndicator from '../../components/ProgressIndicator';
import { resizeImage } from '../../services/FileEditingAPI';
import { FILE_EDIT_API_URL } from '../../config';

export default function Resize() {
    const [file, setFile] = useState(null);
    const [width, setWidth] = useState('');
    const [height, setHeight] = useState('');
    const [unit, setUnit] = useState('px');
    const [lockAspectRatio, setLockAspectRatio] = useState(false);
    const [originalAspectRatio, setOriginalAspectRatio] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    const acceptedTypes = ['image/jpeg', 'image/png'];

    useEffect(() => {
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const aspectRatio = img.width / img.height;
                    setOriginalAspectRatio(aspectRatio);
                    setPreview(e.target.result);
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        } else {
            setPreview(null);
            setOriginalAspectRatio(null);
        }
    }, [file]);

    useEffect(() => {
        if (lockAspectRatio && originalAspectRatio && width) {
            setHeight(Math.round(parseFloat(width) / originalAspectRatio).toString());
        }
    }, [width, lockAspectRatio, originalAspectRatio]);

    useEffect(() => {
        if (lockAspectRatio && originalAspectRatio && height) {
            setWidth(Math.round(parseFloat(height) * originalAspectRatio).toString());
        }
    }, [height, lockAspectRatio, originalAspectRatio]);

    const handleProcess = async () => {
        if (!file || !width || !height) {
            setError('Please select a file and enter dimensions');
            return;
        }

        setLoading(true);
        setError(null);
        setResult(null);

        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('width', width);
            formData.append('height', height);
            formData.append('unit', unit);

            const response = await resizeImage(formData);
            setResult(response);
        } catch (err) {
            setError(err.response?.data?.error || 'Resize failed. Please try again.');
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
                { label: 'Resize Image' }
            ]} />

            <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-yellow-100 rounded-xl flex items-center justify-center">
                    <Maximize2 className="w-6 h-6 text-yellow-700" />
                </div>
                <h1 className="page-title mb-0">Resize Image</h1>
            </div>

            <div className="card">
                <div className="mb-6">
                    <FileUpload
                        onFileSelect={setFile}
                        acceptedTypes={acceptedTypes}
                        maxSizeMB={50}
                    />
                </div>

                {file && (
                    <>
                        {/* Unit Selection */}
                        <div className="mb-6">
                            <div className="flex gap-2 bg-gray-100 p-1 rounded-xl">
                                <button
                                    onClick={() => setUnit('px')}
                                    className={`
                    flex-1 py-3 px-4 rounded-lg font-semibold transition-all duration-200
                    ${unit === 'px'
                                            ? 'bg-primary-600 text-white shadow-sm'
                                            : 'text-gray-600 hover:text-gray-900'
                                        }
                  `}
                                >
                                    Pixels
                                </button>
                                <button
                                    onClick={() => setUnit('cm')}
                                    className={`
                    flex-1 py-3 px-4 rounded-lg font-semibold transition-all duration-200
                    ${unit === 'cm'
                                            ? 'bg-primary-600 text-white shadow-sm'
                                            : 'text-gray-600 hover:text-gray-900'
                                        }
                  `}
                                >
                                    Centimeters
                                </button>
                            </div>
                        </div>

                        {/* Dimension Inputs */}
                        <div className="mb-6">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                                        Width
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            value={width}
                                            onChange={(e) => setWidth(e.target.value)}
                                            placeholder="e.g. 800"
                                            min="1"
                                            className="input-field pr-12"
                                        />
                                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm">
                                            {unit}
                                        </span>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                                        Height
                                    </label>
                                    <div className="relative flex items-center gap-2">
                                        <input
                                            type="number"
                                            value={height}
                                            onChange={(e) => setHeight(e.target.value)}
                                            placeholder="e.g. 600"
                                            min="1"
                                            className="input-field pr-12 flex-1"
                                        />
                                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-sm">
                                            {unit}
                                        </span>
                                        {lockAspectRatio && (
                                            <Lock className="w-5 h-5 text-yellow-600 ml-2" />
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Lock Aspect Ratio */}
                        <div className="mb-6">
                            <label className="flex items-center gap-3 cursor-pointer p-4 rounded-xl border-2 border-gray-200 hover:border-primary-400 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={lockAspectRatio}
                                    onChange={(e) => setLockAspectRatio(e.target.checked)}
                                    className="w-5 h-5 text-primary-600 rounded"
                                />
                                <span className="text-gray-700 font-medium">Lock aspect ratio</span>
                            </label>
                        </div>

                        {error && (
                            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                                <p className="text-sm text-red-700">{error}</p>
                            </div>
                        )}

                        {loading ? (
                            <ProgressIndicator message="Resizing image..." />
                        ) : (
                            <button
                                onClick={handleProcess}
                                disabled={!file || !width || !height}
                                className="btn-accent w-full"
                            >
                                Resize Image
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
                        Resize Complete!
                    </h3>
                    <p className="text-gray-600 mb-6">
                        Image resized successfully
                    </p>
                    <div className="flex gap-4 justify-center">
                        <button onClick={downloadFile} className="btn-primary">
                            <Download className="w-5 h-5" />
                            Download Image
                        </button>
                        <button
                            onClick={() => {
                                setResult(null);
                                setFile(null);
                                setWidth('');
                                setHeight('');
                            }}
                            className="btn-secondary"
                        >
                            Resize Another Image
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
