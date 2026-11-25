<?php

require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/image_color.php';

class UploadController
{
    public function portfolioImage(): void
    {
        $this->storeImage('portfolio', 'pf');
    }

    private function storeImage(string $folder, string $prefix): void
    {
        require_admin();

        if (empty($_FILES['file'])) {
            json_error('No file uploaded');
        }

        $file = $_FILES['file'];
        $uploadError = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($uploadError === UPLOAD_ERR_INI_SIZE || $uploadError === UPLOAD_ERR_FORM_SIZE) {
            json_error('File is larger than the server upload limit (' . ini_get('upload_max_filesize') . '). Increase upload_max_filesize / post_max_size in PHP settings.');
        }
        if ($uploadError !== UPLOAD_ERR_OK) {
            json_error('Upload failed');
        }

        $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
        $videos = ['video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov'];
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $file['tmp_name']);
        finfo_close($finfo);

        if (isset($videos[$mime])) {
            if (($file['size'] ?? 0) > 15 * 1024 * 1024) {
                json_error('Max video size is 15MB');
            }
            $name = $prefix . '-' . date('YmdHis') . '-' . bin2hex(random_bytes(4)) . '.' . $videos[$mime];
            if (!move_uploaded_file($file['tmp_name'], upload_dir($folder) . '/' . $name)) {
                json_error('Could not save file', 500);
            }
            json_response(['url' => public_upload_url($name, $folder), 'filename' => $name, 'kind' => 'video']);
        }

        if (!isset($allowed[$mime])) {
            json_error('Only JPG, PNG, WEBP, GIF images or MP4, WEBM, MOV videos are allowed');
        }

        if (($file['size'] ?? 0) > 12 * 1024 * 1024) {
            json_error('Max file size is 12MB');
        }

        $tmpInfo = @getimagesize($file['tmp_name']);
        $isCmyk = is_array($tmpInfo) && isset($tmpInfo['channels']) && (int) $tmpInfo['channels'] === 4;

        $ext = $allowed[$mime];
        if ($isCmyk) {
            $ext = 'jpg';
        }

        $name = $prefix . '-' . date('YmdHis') . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
        $dest = upload_dir($folder) . '/' . $name;

        if (!move_uploaded_file($file['tmp_name'], $dest)) {
            json_error('Could not save file', 500);
        }

        $normalized = normalize_upload_image($dest);
        if (!empty($normalized['error'])) {
            @unlink($dest);
            json_error($normalized['error']);
        }

        json_response([
            'url' => public_upload_url($name, $folder),
            'filename' => $name,
            'converted_from_cmyk' => !empty($normalized['changed']),
        ]);
    }
}
