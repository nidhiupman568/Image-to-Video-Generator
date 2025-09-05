/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useCallback, useState} from 'react';
import {EditVideoPage} from './components/EditVideoPage';
import {ErrorModal} from './components/ErrorModal';
import {PhotoIcon, VideoCameraIcon} from './components/icons';
import {SavingProgressPage} from './components/SavingProgressPage';
import {VideoPlayer} from './components/VideoPlayer';
import {Video} from './types';

import {GeneratedVideo, GoogleGenAI} from '@google/genai';

const VEO_MODEL_NAME = 'veo-2.0-generate-001';

const ai = new GoogleGenAI({apiKey: process.env.API_KEY});

// ---

function fileToBase64(file: File): Promise<{mimeType: string; data: string}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const data = result.split(',')[1];
      resolve({mimeType: file.type, data});
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

// ---

async function generateVideoFromImageAndText(
  prompt: string,
  image: {mimeType: string; data: string},
): Promise<string> {
  let operation = await ai.models.generateVideos({
    model: VEO_MODEL_NAME,
    prompt,
    image: {
      imageBytes: image.data,
      mimeType: image.mimeType,
    },
    config: {
      numberOfVideos: 1,
    },
  });

  while (!operation.done) {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    console.log('...Generating...');
    operation = await ai.operations.getVideosOperation({operation});
  }

  const generatedVideo = operation.response?.generatedVideos?.[0];
  if (!generatedVideo) {
    throw new Error('Video generation failed to produce a result.');
  }

  const url = decodeURIComponent(generatedVideo.video.uri);
  const res = await fetch(`${url}&key=${process.env.API_KEY}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch video: ${res.status} ${res.statusText}`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

const VIDEO_STYLES = [
  {id: 'cinematic', name: 'Cinematic'},
  {id: 'anime', name: 'Anime'},
  {id: 'stop-motion', name: 'Stop-motion'},
];

/**
 * Main component for the Image to Video Generator app.
 */
export const App: React.FC = () => {
  const [prompt, setPrompt] = useState(
    'the person in the image singing a song.',
  );
  const [videoStyle, setVideoStyle] = useState('cinematic');
  const [image, setImage] = useState<{
    file: File;
    dataUrl: string;
    base64: {mimeType: string; data: string};
  } | null>(null);
  const [playingVideo, setPlayingVideo] = useState<Video | null>(null);
  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string[] | null>(
    null,
  );

  const handleImageChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      const base64 = await fileToBase64(file);
      setImage({
        file,
        dataUrl: URL.createObjectURL(file),
        base64,
      });
      // Clear the input value to allow re-uploading the same file
      event.target.value = '';
    }
  };

  const handleGenerateVideo = async (promptOverride?: string) => {
    if (!image) {
      setGenerationError(['Please provide an image to generate a video.']);
      return;
    }

    const stylePrefixes: {[key: string]: string} = {
      cinematic: 'A cinematic video of',
      anime: 'An anime style video of',
      'stop-motion': 'A stop-motion animation of',
    };

    const fullPrompt =
      promptOverride ?? `${stylePrefixes[videoStyle]} ${prompt}`;

    if (!fullPrompt.trim()) {
      setGenerationError(['Please provide a text prompt.']);
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);

    try {
      const videoSrc = await generateVideoFromImageAndText(
        fullPrompt,
        image.base64,
      );
      const newVideo: Video = {
        id: self.crypto.randomUUID(),
        title: 'Your Generated Video',
        description: fullPrompt,
        videoUrl: videoSrc,
      };
      setPlayingVideo(newVideo);
    } catch (error) {
      console.error('Video generation failed:', error);
      setGenerationError([
        'Video generation failed.',
        'This feature may only be available on the Paid Tier. Please select your Cloud Project to get started.',
      ]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDrop = useCallback(
    async (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const file = event.dataTransfer.files?.[0];
      if (file && file.type.startsWith('image/')) {
        const base64 = await fileToBase64(file);
        setImage({
          file,
          dataUrl: URL.createObjectURL(file),
          base64,
        });
      }
    },
    [],
  );

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  if (isGenerating) {
    return <SavingProgressPage />;
  }

  if (editingVideo) {
    return (
      <EditVideoPage
        video={editingVideo}
        onCancel={() => {
          if (editingVideo?.videoUrl) {
            URL.revokeObjectURL(editingVideo.videoUrl);
          }
          setEditingVideo(null);
        }}
        onSave={(updatedVideo) => {
          if (editingVideo?.videoUrl) {
            URL.revokeObjectURL(editingVideo.videoUrl);
          }
          setEditingVideo(null);
          handleGenerateVideo(updatedVideo.description);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
      <div className="mx-auto max-w-[1080px]">
        <header className="p-6 md:p-8 text-center">
          <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-purple-400 via-pink-500 to-red-500 text-transparent bg-clip-text inline-flex items-center gap-4">
            <VideoCameraIcon className="w-10 h-10 md:w-12 md:h-12" />
            <span>Image to Video Generator</span>
          </h1>
          <p className="text-gray-400 mt-2 text-lg">
            Bring your images to life with a simple text prompt.
          </p>
        </header>

        <main className="px-4 md:px-8 pb-8">
          <div className="bg-gray-800/50 p-6 md:p-8 rounded-lg">
            <div className="grid md:grid-cols-2 gap-8">
              <div className="flex flex-col gap-4">
                <label
                  htmlFor="image-upload-area"
                  className="block text-sm font-medium text-gray-300">
                  1. Upload an Image
                </label>
                <div
                  id="image-upload-area"
                  className="relative flex justify-center items-center w-full h-64 md:h-full border-2 border-dashed border-gray-600 rounded-lg group hover:border-purple-500 transition-colors"
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onClick={() => document.getElementById('image-upload')?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      document.getElementById('image-upload')?.click();
                    }
                  }}
                  aria-label="Image upload area">
                  {image ? (
                    <img
                      src={image.dataUrl}
                      alt="Preview"
                      className="h-full w-full object-contain rounded-lg p-2"
                    />
                  ) : (
                    <div className="text-center p-4 cursor-pointer">
                      <PhotoIcon className="mx-auto h-12 w-12 text-gray-500 group-hover:text-purple-400 transition-colors" />
                      <p className="mt-2 text-sm text-gray-400">
                        <span className="font-semibold text-purple-400">
                          Click to upload
                        </span>{' '}
                        or drag and drop
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        PNG, JPG, WEBP, etc.
                      </p>
                    </div>
                  )}
                  <input
                    id="image-upload"
                    type="file"
                    className="sr-only"
                    accept="image/*"
                    onChange={handleImageChange}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-4 justify-between">
                <div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      2. Select a Style
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {VIDEO_STYLES.map((style) => (
                        <button
                          key={style.id}
                          onClick={() => setVideoStyle(style.id)}
                          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                            videoStyle === style.id
                              ? 'bg-purple-600 text-white'
                              : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
                          }`}>
                          {style.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4">
                    <label
                      htmlFor="description"
                      className="block text-sm font-medium text-gray-300 mb-2">
                      3. Describe what should happen
                    </label>
                    <textarea
                      id="description"
                      rows={6}
                      className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-shadow duration-200"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="e.g., the person singing a rock song."
                    />
                  </div>
                </div>
                <button
                  onClick={() => handleGenerateVideo()}
                  disabled={!image || !prompt || isGenerating}
                  className="w-full px-6 py-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed flex items-center justify-center">
                  Generate Video
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {playingVideo && (
        <VideoPlayer
          video={playingVideo}
          onClose={() => {
            if (playingVideo?.videoUrl) {
              URL.revokeObjectURL(playingVideo.videoUrl);
            }
            setPlayingVideo(null);
          }}
          onEdit={() => {
            setEditingVideo(playingVideo);
            setPlayingVideo(null);
          }}
        />
      )}

      {generationError && (
        <ErrorModal
          message={generationError}
          onClose={() => setGenerationError(null)}
          onSelectKey={async () => await window.aistudio?.openSelectKey()}
        />
      )}
    </div>
  );
};