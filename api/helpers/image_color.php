<?php

/**
 * Web browsers expect RGB. CMYK (print) JPEGs look wrong in Chrome/Edge/Firefox.
 */
function image_is_cmyk(string $path): bool
{
    $info = @getimagesize($path);
    return is_array($info) && isset($info['channels']) && (int) $info['channels'] === 4;
}

/**
 * Normalize an uploaded image to web-safe RGB when needed.
 * Returns ['changed' => bool, 'error' => string|null]
 */
function normalize_upload_image(string $path): array
{
    if (!is_file($path)) {
        return ['changed' => false, 'error' => 'File missing'];
    }

    $info = @getimagesize($path);
    if (!$info) {
        return ['changed' => false, 'error' => null];
    }

    $isCmyk = isset($info['channels']) && (int) $info['channels'] === 4;
    if (!$isCmyk) {
        return ['changed' => false, 'error' => null];
    }

    if (extension_loaded('imagick')) {
        try {
            $img = new Imagick($path);
            $img->transformImageColorspace(Imagick::COLORSPACE_SRGB);
            $img->setImageFormat('jpeg');
            $img->setImageCompressionQuality(92);
            $tmp = $path . '.rgb.jpg';
            $img->writeImage($tmp);
            $img->clear();
            $img->destroy();
            if (is_file($tmp) && filesize($tmp) > 0) {
                @unlink($path);
                rename($tmp, $path);
                return ['changed' => true, 'error' => null];
            }
        } catch (Throwable $e) {
            // fall through
        }
    }

    if (stripos(PHP_OS, 'WIN') === 0 && function_exists('exec')) {
        $tmp = $path . '.rgb.jpg';
        $ps1 = $path . '.convert.ps1';
        $src = str_replace("'", "''", $path);
        $dst = str_replace("'", "''", $tmp);
        $script = <<<PS
Add-Type -AssemblyName System.Drawing
\$src = '$src'
\$dst = '$dst'
\$img = [System.Drawing.Image]::FromFile(\$src)
\$bmp = New-Object System.Drawing.Bitmap \$img.Width, \$img.Height
\$g = [System.Drawing.Graphics]::FromImage(\$bmp)
\$g.DrawImage(\$img, 0, 0, \$img.Width, \$img.Height)
\$g.Dispose()
\$img.Dispose()
\$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { \$_.MimeType -eq 'image/jpeg' }
\$enc = New-Object System.Drawing.Imaging.EncoderParameters 1
\$enc.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, 92L)
\$bmp.Save(\$dst, \$codec, \$enc)
\$bmp.Dispose()
PS;
        file_put_contents($ps1, $script);
        $cmd = 'powershell -NoProfile -ExecutionPolicy Bypass -File ' . escapeshellarg($ps1);
        $out = [];
        $code = 1;
        exec($cmd . ' 2>&1', $out, $code);
        @unlink($ps1);

        if ($code === 0 && is_file($tmp) && filesize($tmp) > 0) {
            $check = @getimagesize($tmp);
            if ($check && (!isset($check['channels']) || (int) $check['channels'] === 3)) {
                @unlink($path);
                rename($tmp, $path);
                return ['changed' => true, 'error' => null];
            }
        }
        @unlink($tmp);
    }

    return [
        'changed' => false,
        'error' => 'This image is CMYK (print color). Export it as RGB/sRGB JPG or PNG from Photoshop, then upload again.',
    ];
}
