<?php

class HealthController
{
    public function check(): void
    {
        json_response([
            'status' => 'ok',
            'message' => 'PHP API is connected',
        ]);
    }
}
