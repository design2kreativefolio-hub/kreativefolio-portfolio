<?php

require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/image_color.php';

/**
 * Media library: upload photos / videos, list everything uploaded, delete library files.
 * Files live in api/uploads/media (library) and api/uploads/portfolio (older project uploads, read-only here).
 */
class MediaController
{
    private const IMAGES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    private const VIDEOS = ['video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov'];
    private const MAX_IMAGE = 12 * 1024 * 1024;
    private const MAX_VIDEO = 50 * 1024 * 1024;

    public function index(): void
    {
        require_admin();
        $items = [];
        foreach (['media' => true, 'portfolio' => false] as $folder => $deletable) {
            $dir = upload_dir($folder);
            foreach (scandir($dir) ?: [] as $name) {
                $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
                $path = $dir . '/' . $name;
                if ($name[0] === '.' || !is_file($path) || !in_array($ext, array_merge(array_values(self::IMAGES), array_values(self::VIDEOS), ['jpeg']), true)) {
                    continue;
                }
                $items[] = [
                    'name' => $name,
                    'folder' => $folder,
                    'url' => public_upload_url($name, $folder),
                    'kind' => in_array($ext, array_values(self::VIDEOS), true) ? 'video' : 'image',
                    'size' => filesize($path),
                    'modified' => filemtime($path),
                    'deletable' => $deletable,
                ];
            }
        }
        usort($items, fn ($a, $b) => $b['modified'] <=> $a['modified']);
        json_response(['items' => $items]);
    }

    public function store(): void
    {
        require_admin();
        if (empty($_FILES['file'])) {
            json_error('No file uploaded');
        }
        $file = $_FILES['file'];
        $err = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) {
            json_error('File is larger than the server upload limit (' . ini_get('upload_max_filesize') . ').');
        }
        if ($err !== UPLOAD_ERR_OK) {
            json_error('Upload failed');
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $file['tmp_name']);
        finfo_close($finfo);

        $isVideo = isset(self::VIDEOS[$mime]);
        if (!$isVideo && !isset(self::IMAGES[$mime])) {
            json_error('Only JPG, PNG, WEBP, GIF images or MP4, WEBM, MOV videos are allowed');
        }
        $size = (int) ($file['size'] ?? 0);
        if ($isVideo && $size > self::MAX_VIDEO) {
            json_error('Max video size is 50MB');
        }
        if (!$isVideo && $size > self::MAX_IMAGE) {
            json_error('Max image size is 12MB');
        }

        $info = $isVideo ? null : @getimagesize($file['tmp_name']);
        $ext = $isVideo ? self::VIDEOS[$mime] : self::IMAGES[$mime];
        if (is_array($info) && (int) ($info['channels'] ?? 0) === 4) {
            $ext = 'jpg'; // CMYK uploads are converted to RGB JPEG below
        }

        $base = strtolower(pathinfo((string) ($file['name'] ?? 'file'), PATHINFO_FILENAME));
        $base = trim(preg_replace('/[^a-z0-9]+/', '-', $base), '-');
        $base = substr($base !== '' ? $base : 'file', 0, 40);
        $name = $base . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
        $dest = upload_dir('media') . '/' . $name;

        if (!move_uploaded_file($file['tmp_name'], $dest)) {
            json_error('Could not save file', 500);
        }
        if (!$isVideo) {
            $normalized = normalize_upload_image($dest);
            if (!empty($normalized['error'])) {
                @unlink($dest);
                json_error($normalized['error']);
            }
        }

        json_response([
            'name' => $name,
            'folder' => 'media',
            'url' => public_upload_url($name, 'media'),
            'kind' => $isVideo ? 'video' : 'image',
            'size' => (int) filesize($dest),
            'modified' => (int) filemtime($dest),
            'deletable' => true,
        ], 201);
    }

    public function destroy(): void
    {
        require_admin();
        $name = basename((string) ($_GET['name'] ?? ''));
        $path = upload_dir('media') . '/' . $name;
        if ($name === '' || $name[0] === '.' || !is_file($path)) {
            json_error('File not found', 404);
        }
        @unlink($path);
        json_response(['message' => 'Deleted']);
    }
}
