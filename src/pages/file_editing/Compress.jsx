import { useState, useEffect, useRef } from 'react';
import { Download, FileText, FileImage, Video, ArrowRight, FileDown, Layers, AlertCircle } from 'lucide-react';
import Breadcrumb from '../../components/Breadcrumb';
import FileUpload from '../../components/FileUpload';
import ProgressIndicator from '../../components/ProgressIndicator';
import { compressFile, compressVideo, generateJobId, subscribeToProgress } from '../../services/FileEditingAPI';
import { FILE_EDIT_API_URL } from '../../config';

export default function Compress() {
    const [file, setFile] = useState(null);
    const [targetSize, setTargetSize] = useState('');
    const [sizeUnit, setSizeUnit] = useState('KB');
    const [compressionMode, setCompressionMode] = useState('exact');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    // Video compression state
    const [videoFile, setVideoFile] = useState(null);
    const [videoTargetSize, setVideoTargetSize] = useState(10);
    const [videoQuality, setVideoQuality] = useState('medium');
    const [videoResolution, setVideoResolution] = useState('auto');
    const [videoLoading, setVideoLoading] = useState(false);
    const [videoResult, setVideoResult] = useState(null);
    const [videoError, setVideoError] = useState(null);
    const [uploadProgress, setUploadProgress] = useState(0);

    // Compression progress state
    const [compressionProgress, setCompressionProgress] = useState({
        pass: 0,
        percent: 0,
        message: '',
        stage: 'idle'
    });
    const [showStuckHint, setShowStuckHint] = useState(false);
    const loadingStartRef = useRef(null);

    // Show hint if video has been loading for more than 55 seconds (upload or compression taking long)
    useEffect(() => {
        if (!videoLoading) {
            setShowStuckHint(false);
            loadingStartRef.current = null;
            return;
        }
        if (!loadingStartRef.current) loadingStartRef.current = Date.now();
        const t = setTimeout(() => {
            if (videoLoading && loadingStartRef.current && Date.now() - loadingStartRef.current > 55000) {
                setShowStuckHint(true);
            }
        }, 56000);
        return () => clearTimeout(t);
    }, [videoLoading]);

    const acceptedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    const videoAcceptedTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo', 'video/x-matroska'];

    const handleCompress = async () => {
        if (!file || !targetSize) {
            setError('Please select a file and enter target size');
            return;
        }

        setLoading(true);
        setError(null);
        setResult(null);

        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('targetSize', targetSize);
            formData.append('sizeUnit', sizeUnit);
            formData.append('mode', compressionMode);

            const response = await compressFile(formData);
            setResult(response);
        } catch (err) {
            setError(err.response?.data?.error || 'Compression failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const downloadFile = () => {
        if (result?.downloadUrl) {
            const link = document.createElement('a');

            let fullUrl = result.downloadUrl;
            if (!fullUrl.startsWith('http')) {
                // Strip leading /api if present, as FILE_EDIT_API_URL already includes it (or equivalent)
                const relativePath = fullUrl.startsWith('/api/') ? fullUrl.substring(4) : fullUrl;
                // Ensure FILE_EDIT_API_URL doesn't have trailing slash for clean join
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

    // Video compression handler
    const handleVideoCompress = async () => {
        if (!videoFile || !videoTargetSize) {
            setVideoError('Please select a video file and enter target size');
            return;
        }

        if (videoTargetSize < 1 || videoTargetSize > 100) {
            setVideoError('Target size must be between 1 and 100 MB');
            return;
        }

        setVideoLoading(true);
        setVideoError(null);
        setVideoResult(null);
        setUploadProgress(0);
        setCompressionProgress({ pass: 0, percent: 0, message: 'Preparing...', stage: 'idle' });

        // Generate unique job ID for progress tracking
        const jobId = generateJobId();
        let eventSource = null;

        try {
            const formData = new FormData();
            formData.append('video', videoFile);
            formData.append('targetSize', videoTargetSize);
            formData.append('quality', videoQuality);
            formData.append('resolution', videoResolution);

            // Start listening for progress updates via SSE
            eventSource = subscribeToProgress(jobId, (progress) => {
                setCompressionProgress(progress);
            }, (error) => {
                console.error('Progress subscription error:', error);
            });

            const response = await compressVideo(formData, (progressEvent) => {
                const total = progressEvent.total || 1;
                const progress = Math.round((progressEvent.loaded * 100) / total);
                setUploadProgress(progress);
                if (progress >= 100) {
                    setCompressionProgress(prev => ({ ...prev, pass: 0, percent: 0, message: 'Upload complete. Compressing video (this may take 2–5 min)...', stage: 'uploading' }));
                }
            }, jobId);

            setVideoResult(response);
        } catch (err) {
            setVideoError(err.response?.data?.error || 'Video compression failed. Please try again.');
        } finally {
            setVideoLoading(false);
            setUploadProgress(0);
            setCompressionProgress({ pass: 0, percent: 0, message: '', stage: 'idle' });
            if (eventSource) {
                eventSource.close();
            }
        }
    };

    const downloadVideoFile = () => {
        if (videoResult?.downloadUrl) {
            const link = document.createElement('a');

            let fullUrl = videoResult.downloadUrl;
            if (!fullUrl.startsWith('http')) {
                const relativePath = fullUrl.startsWith('/api/') ? fullUrl.substring(4) : fullUrl;
                const baseUrl = FILE_EDIT_API_URL.replace(/\/$/, '');
                fullUrl = `${baseUrl}${relativePath}`;
            }

            link.href = fullUrl;
            link.download = videoResult.filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    };

    return (
        <div className="max-w-4xl mx-auto pb-10">
            <Breadcrumb items={[
                { label: 'File Editing', link: '/file-editing' },
                { label: 'File Compression' }
            ]} />

            <h1 className="page-title mb-6">Compress File</h1>

            {/* File Type Flow - 5 icons */}
            <div className="flex items-center justify-center gap-2 mb-6">
                <div className="w-12 h-12 bg-yellow-500 rounded-lg flex items-center justify-center relative">
                    <FileText className="w-6 h-6 text-white" />
                    <span className="absolute top-1 left-1 text-[10px] font-bold text-white">PDF</span>
                    <FileDown className="w-4 h-4 text-white absolute bottom-1 right-1" />
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
                <div className="w-12 h-12 bg-purple-500 rounded-lg flex items-center justify-center">
                    <FileImage className="w-6 h-6 text-white" />
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
                <div className="w-12 h-12 bg-purple-500 rounded-lg flex items-center justify-center">
                    <Video className="w-6 h-6 text-white" />
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
                <div className="w-12 h-12 bg-yellow-500 rounded-lg flex items-center justify-center">
                    <Layers className="w-6 h-6 text-white" />
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
                <div className="w-12 h-12 bg-yellow-500 rounded-lg flex items-center justify-center">
                    <FileDown className="w-6 h-6 text-white" />
                </div>
            </div>

            <p className="text-gray-600 text-center mb-8">
                Compress PDF, image or video files to specific dimensions for form submission requirements.
            </p>

            <div className="card">
                <div className="mb-6">
                    <label className="section-title block">Upload file to compress</label>
                    <FileUpload
                        onFileSelect={setFile}
                        acceptedTypes={acceptedTypes}
                        maxSizeMB={50}
                    />
                </div>

                {file && (
                    <>
                        <div className="mb-6">
                            <label className="section-title block mb-4">Custom Size</label>
                            <div className="space-y-3">
                                <label className="flex items-center gap-3 cursor-pointer p-4 rounded-xl border-2 border-gray-200 hover:border-primary-400 transition-colors">
                                    <input
                                        type="radio"
                                        name="mode"
                                        value="exact"
                                        checked={compressionMode === 'exact'}
                                        onChange={(e) => setCompressionMode(e.target.value)}
                                        className="w-5 h-5 text-primary-600"
                                    />
                                    <span className="text-gray-700 font-medium">Specific size (e.g. 200 KB)</span>
                                </label>
                                <label className="flex items-center gap-3 cursor-pointer p-4 rounded-xl border-2 border-gray-200 hover:border-primary-400 transition-colors">
                                    <input
                                        type="radio"
                                        name="mode"
                                        value="less"
                                        checked={compressionMode === 'less'}
                                        onChange={(e) => setCompressionMode(e.target.value)}
                                        className="w-5 h-5 text-primary-600"
                                    />
                                    <span className="text-gray-700 font-medium">Less than (e.g. 200 KB)</span>
                                </label>
                            </div>
                        </div>

                        {compressionMode && (
                            <div className="mb-6">
                                <label className="section-title block mb-3">Target Size</label>
                                <div className="flex gap-3">
                                    <input
                                        type="number"
                                        value={targetSize}
                                        onChange={(e) => setTargetSize(e.target.value)}
                                        placeholder="200"
                                        min="1"
                                        className="input-field flex-1"
                                    />
                                    <select
                                        value={sizeUnit}
                                        onChange={(e) => setSizeUnit(e.target.value)}
                                        className="input-field w-32"
                                    >
                                        <option value="KB">KB</option>
                                        <option value="MB">MB</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                                <p className="text-sm text-red-700">{error}</p>
                            </div>
                        )}

                        {loading ? (
                            <ProgressIndicator message="Compressing file..." />
                        ) : (
                            <button
                                onClick={handleCompress}
                                disabled={!file || !targetSize}
                                className="btn-accent w-full"
                            >
                                Compress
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
                        Compression Complete!
                    </h3>
                    <p className="text-gray-600 mb-6">
                        Original size: {result.originalSize} → Compressed size: {result.compressedSize}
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
                                setTargetSize('');
                            }}
                            className="btn-secondary"
                        >
                            Process Another File
                        </button>
                    </div>
                </div>
            )}

            {/* Video Compression Section */}
            <div className="mt-12">
                <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                    <div className="w-10 h-10 bg-purple-500 rounded-lg flex items-center justify-center">
                        <Video className="w-5 h-5 text-white" />
                    </div>
                    Video Compression
                </h2>
                <p className="text-gray-600 mb-6">
                    Compress video files to a specific size for form submission requirements.
                </p>

                <div className="card">
                    <div className="mb-6">
                        <label className="section-title block">Upload video to compress</label>
                        <FileUpload
                            onFileSelect={setVideoFile}
                            acceptedTypes={videoAcceptedTypes}
                            maxSizeMB={100}
                        />
                        <p className="text-xs text-gray-500 mt-2">Supported: MP4, WebM, MOV, AVI, MKV (max 100MB)</p>
                    </div>

                    {videoFile && (
                        <>
                            <div className="mb-6">
                                <label className="section-title block mb-3">Target Size (MB)</label>
                                <div className="flex items-center gap-4">
                                    <input
                                        type="range"
                                        min="1"
                                        max="100"
                                        value={videoTargetSize}
                                        onChange={(e) => setVideoTargetSize(parseInt(e.target.value))}
                                        className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary-600"
                                    />
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            min="1"
                                            max="100"
                                            value={videoTargetSize}
                                            onChange={(e) => {
                                                const val = parseInt(e.target.value) || 1;
                                                setVideoTargetSize(Math.min(100, Math.max(1, val)));
                                            }}
                                            className="input-field w-20 text-center"
                                        />
                                        <span className="text-gray-600 font-medium">MB</span>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 mb-6">
                                <div>
                                    <label className="section-title block mb-3">Quality</label>
                                    <select
                                        value={videoQuality}
                                        onChange={(e) => setVideoQuality(e.target.value)}
                                        className="input-field w-full"
                                    >
                                        <option value="low">Low (Faster)</option>
                                        <option value="medium">Medium (Balanced)</option>
                                        <option value="high">High (Slower)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="section-title block mb-3">Resolution</label>
                                    <select
                                        value={videoResolution}
                                        onChange={(e) => setVideoResolution(e.target.value)}
                                        className="input-field w-full"
                                    >
                                        <option value="auto">Auto (Keep Original)</option>
                                        <option value="1080">1080p</option>
                                        <option value="720">720p</option>
                                        <option value="480">480p</option>
                                    </select>
                                </div>
                            </div>

                            {/* Disclaimer */}
                            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                                <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                                <p className="text-sm text-amber-700">
                                    Final size may slightly vary depending on video content. Compression can take 2–5 minutes for longer videos—please wait and check the backend terminal for progress.
                                </p>
                            </div>

                            {videoError && (
                                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                                    <p className="text-sm text-red-700">{videoError}</p>
                                </div>
                            )}

                            {videoLoading ? (
                                <div className="space-y-4">
                                    {/* Hint if stuck for ~1 min */}
                                    {showStuckHint && (
                                        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                                            <p className="font-medium mb-1">Taking longer than usual?</p>
                                            <p className="mb-2">Make sure the File Edit backend is running: open a terminal in the <code className="bg-amber-100 px-1 rounded">file_edit_backend</code> folder and run <code className="bg-amber-100 px-1 rounded">npm start</code> (server: <code className="bg-amber-100 px-1 rounded">http://localhost:8002</code>). Check the terminal for any error logs.</p>
                                            <p>Compression can take 2–5 minutes for longer videos.</p>
                                        </div>
                                    )}

                                    {/* Upload Progress */}
                                    {uploadProgress > 0 && uploadProgress < 100 && (
                                        <div className="mb-4">
                                            <div className="flex justify-between text-sm text-gray-600 mb-1">
                                                <span>Uploading video...</span>
                                                <span>{uploadProgress}%</span>
                                            </div>
                                            <div className="w-full bg-gray-200 rounded-full h-2">
                                                <div
                                                    className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                                                    style={{ width: `${uploadProgress}%` }}
                                                ></div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Compression Progress */}
                                    {uploadProgress >= 100 && (
                                        <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200 rounded-xl p-6">
                                            <div className="flex items-center gap-3 mb-4">
                                                <div className="w-10 h-10 bg-purple-500 rounded-full flex items-center justify-center animate-pulse">
                                                    <Video className="w-5 h-5 text-white" />
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-gray-900">
                                                        {compressionProgress.stage === 'analyzing' ? 'Pass 1: Analyzing Video' :
                                                            compressionProgress.stage === 'compressing' ? 'Pass 2: Compressing Video' :
                                                                'Processing...'}
                                                    </p>
                                                    <p className="text-sm text-gray-600">{compressionProgress.message || 'Please wait...'}</p>
                                                </div>
                                            </div>

                                            {/* Overall Progress Bar */}
                                            <div className="mb-3">
                                                <div className="flex justify-between text-sm text-gray-600 mb-1">
                                                    <span>Overall Progress</span>
                                                    <span>
                                                        {compressionProgress.stage === 'analyzing'
                                                            ? `${Math.round(compressionProgress.percent / 2)}%`
                                                            : compressionProgress.stage === 'compressing'
                                                                ? `${Math.round(50 + compressionProgress.percent / 2)}%`
                                                                : '0%'}
                                                    </span>
                                                </div>
                                                <div className="w-full bg-gray-200 rounded-full h-3">
                                                    <div
                                                        className="bg-gradient-to-r from-purple-500 to-blue-500 h-3 rounded-full transition-all duration-500"
                                                        style={{
                                                            width: `${compressionProgress.stage === 'analyzing'
                                                                ? compressionProgress.percent / 2
                                                                : compressionProgress.stage === 'compressing'
                                                                    ? 50 + compressionProgress.percent / 2
                                                                    : 0}%`
                                                        }}
                                                    ></div>
                                                </div>
                                            </div>

                                            {/* Pass Progress Indicator */}
                                            <div className="flex gap-2 mt-4">
                                                <div className={`flex-1 rounded-lg p-3 text-center ${compressionProgress.stage === 'analyzing' ? 'bg-purple-100 border-2 border-purple-400' :
                                                    compressionProgress.pass >= 1 ? 'bg-green-100 border border-green-300' : 'bg-gray-100'
                                                    }`}>
                                                    <p className="text-xs font-medium text-gray-700">Pass 1</p>
                                                    <p className="text-lg font-bold text-purple-700">
                                                        {compressionProgress.stage === 'analyzing' ? `${compressionProgress.percent}%` :
                                                            compressionProgress.pass >= 1 || compressionProgress.stage === 'compressing' ? '✓' : '—'}
                                                    </p>
                                                    <p className="text-xs text-gray-500">Analysis</p>
                                                </div>
                                                <div className={`flex-1 rounded-lg p-3 text-center ${compressionProgress.stage === 'compressing' ? 'bg-blue-100 border-2 border-blue-400' :
                                                    compressionProgress.pass >= 2 && compressionProgress.percent === 100 ? 'bg-green-100 border border-green-300' : 'bg-gray-100'
                                                    }`}>
                                                    <p className="text-xs font-medium text-gray-700">Pass 2</p>
                                                    <p className="text-lg font-bold text-blue-700">
                                                        {compressionProgress.stage === 'compressing' ? `${compressionProgress.percent}%` :
                                                            compressionProgress.pass >= 2 && compressionProgress.percent === 100 ? '✓' : '—'}
                                                    </p>
                                                    <p className="text-xs text-gray-500">Compression</p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {uploadProgress < 100 && (
                                        <ProgressIndicator
                                            message={uploadProgress === 0 ? 'Connecting & uploading video...' : 'Uploading video...'}
                                        />
                                    )}
                                </div>
                            ) : (
                                <button
                                    onClick={handleVideoCompress}
                                    disabled={!videoFile}
                                    className="btn-accent w-full"
                                >
                                    Compress Video
                                </button>
                            )}
                        </>
                    )}
                </div>

                {videoResult && (
                    <div className="card mt-6 text-center">
                        <div className={`w-16 h-16 ${videoResult.targetAchieved ? 'bg-green-100' : 'bg-amber-100'} rounded-full flex items-center justify-center mx-auto mb-4`}>
                            <Download className={`w-8 h-8 ${videoResult.targetAchieved ? 'text-green-600' : 'text-amber-600'}`} />
                        </div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">
                            Video Compression Complete!
                        </h3>

                        {/* Target Status Badge */}
                        {videoResult.targetAchieved ? (
                            <div className="inline-flex items-center gap-2 bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm font-medium mb-4">
                                <span>✓</span> Target size achieved
                            </div>
                        ) : (
                            <div className="inline-flex items-center gap-2 bg-amber-100 text-amber-700 px-3 py-1 rounded-full text-sm font-medium mb-4">
                                <AlertCircle className="w-4 h-4" /> {videoResult.sizeDifference}
                            </div>
                        )}

                        <div className="text-gray-600 mb-4 space-y-1">
                            <p>Original size: {videoResult.originalSize} → Final size: <span className="font-semibold">{videoResult.finalSize}</span></p>
                            <p>Target: {videoResult.targetSize}</p>
                            <p>Compression ratio: {videoResult.compressionRatio}</p>
                            {videoResult.duration && <p className="text-sm">Duration: {videoResult.duration}</p>}
                        </div>

                        {/* Warning Message */}
                        {videoResult.warning && (
                            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700">
                                <AlertCircle className="w-4 h-4 inline mr-2" />
                                {videoResult.warning}
                            </div>
                        )}

                        {/* Tip for failed target */}
                        {!videoResult.targetAchieved && (
                            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-700">
                                💡 Tip: Try reducing resolution to 480p or use a shorter video for smaller file sizes.
                            </div>
                        )}

                        <div className="flex gap-4 justify-center">
                            <button onClick={downloadVideoFile} className="btn-primary">
                                <Download className="w-5 h-5" />
                                Download Video
                            </button>
                            <button
                                onClick={() => {
                                    setVideoResult(null);
                                    setVideoFile(null);
                                    setVideoTargetSize(10);
                                }}
                                className="btn-secondary"
                            >
                                Compress Another Video
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
