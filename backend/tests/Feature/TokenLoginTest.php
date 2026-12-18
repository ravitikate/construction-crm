<?php

namespace Tests\Feature;

use Tests\TestCase;

class TokenLoginTest extends TestCase
{
    public function test_frontend_token_login_does_not_require_a_csrf_cookie(): void
    {
        $this->withHeader('Origin', 'http://localhost:3000')
            ->postJson('/api/login', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['username', 'password']);
    }
}
