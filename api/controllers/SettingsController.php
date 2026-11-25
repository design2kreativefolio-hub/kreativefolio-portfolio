<?php

require_once __DIR__ . '/../helpers/auth.php';

class SettingsController
{
    public function index(): void
    {
        $rows = db()->query('SELECT setting_key, setting_value FROM site_settings')->fetchAll();
        $settings = [];
        foreach ($rows as $row) {
            $settings[$row['setting_key']] = $row['setting_value'];
        }
        json_response(['settings' => $settings]);
    }

    public function update(): void
    {
        require_admin();
        $body = json_body();
        $settings = $body['settings'] ?? null;

        if (!is_array($settings)) {
            json_error('settings object is required');
        }

        foreach ($settings as $key => $value) {
            $key = trim((string) $key);
            if ($key === '') {
                continue;
            }
            if (is_array($value) || is_object($value)) {
                $value = json_encode($value);
            }
            db_upsert_setting($key, (string) $value);
        }

        $this->index();
    }
}
