<?php

/**
 * Simple router: METHOD + path => [Controller, method]
 */
return [
    'GET /health' => ['HealthController', 'check'],
    'GET /setup' => ['SetupController', 'run'],

    'POST /auth/login' => ['AuthController', 'login'],
    'GET /auth/me' => ['AuthController', 'me'],
    'POST /auth/logout' => ['AuthController', 'logout'],
    'GET /auth/users' => ['AuthController', 'users'],
    'POST /auth/users' => ['AuthController', 'createUser'],
    'PUT /auth/users' => ['AuthController', 'updateUser'],
    'DELETE /auth/users' => ['AuthController', 'deleteUser'],
    'PUT /auth/password' => ['AuthController', 'changePassword'],

    'GET /portfolio' => ['PortfolioController', 'index'],
    'GET /portfolio/item' => ['PortfolioController', 'show'],
    'POST /portfolio' => ['PortfolioController', 'store'],
    'PUT /portfolio' => ['PortfolioController', 'update'],
    'DELETE /portfolio' => ['PortfolioController', 'destroy'],

    'GET /settings' => ['SettingsController', 'index'],
    'PUT /settings' => ['SettingsController', 'update'],

    'GET /media' => ['MediaController', 'index'],
    'POST /media' => ['MediaController', 'store'],
    'DELETE /media' => ['MediaController', 'destroy'],

    'POST /upload/portfolio' => ['UploadController', 'portfolioImage'],

    'GET /case-studies' => ['CaseStudyController', 'index'],
    'GET /case-studies/item' => ['CaseStudyController', 'show'],
    'POST /case-studies' => ['CaseStudyController', 'store'],
    'PUT /case-studies' => ['CaseStudyController', 'update'],
    'DELETE /case-studies' => ['CaseStudyController', 'destroy'],

    'POST /case-sections' => ['CaseStudyController', 'storeSection'],
    'PUT /case-sections' => ['CaseStudyController', 'updateSection'],
    'DELETE /case-sections' => ['CaseStudyController', 'destroySection'],
];
