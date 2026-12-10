<?php

namespace Tests\Feature;

use App\Http\Controllers\JournalEntryController;
use App\Models\Account;
use App\Models\BalanceChecksum;
use App\Models\Configuration;
use App\Models\Entry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Tests\TestCase;

class JournalEntryControllerTest extends TestCase
{
    use RefreshDatabase;

    public function test_cash_entry_creates_balance_checksum(): void
    {
        Configuration::create([
            'config_name' => 'Codigo cuenta general',
            'config_value' => '1.1',
        ]);

        BalanceChecksum::create([
            'checksum_date' => '2026-12-10 10:00:00',
            'checksum' => 100,
            'budget' => 50,
            'cbte_cont_nro' => 'OLD-1',
            'balance' => 100,
        ]);

        $account = Account::create([
            'account_code' => '1.1.01',
            'name' => 'Caja principal',
            'account_type' => 'Apropiacion',
        ]);

        $request = Request::create('/api/journal-entries', 'POST', [
            'entry_date' => '2026-12-10 12:30:00',
            'account_id' => $account->account_id,
            'details' => 'Ingreso de caja',
            'balance' => 25.5,
            'document_type' => 'RECIBO',
            'document_number' => '000123',
        ]);

        $response = app(JournalEntryController::class)->store($request);

        $this->assertSame(201, $response->getStatusCode());
        $this->assertDatabaseHas('entry', [
            'account_id' => $account->account_id,
            'balance' => 25.5,
            'cbte_cont_nro' => '000123',
        ]);

        $checksum = BalanceChecksum::query()->orderByDesc('checksum_id')->first();
        $this->assertNotNull($checksum);
        $this->assertEquals(125.5, (float) $checksum->checksum);
        $this->assertEquals(25.5, (float) $checksum->balance);
        $this->assertSame('000123', $checksum->cbte_cont_nro);
    }

    public function test_non_cash_entry_does_not_create_balance_checksum(): void
    {
        Configuration::create([
            'config_name' => 'Codigo cuenta general',
            'config_value' => '1.1',
        ]);

        $account = Account::create([
            'account_code' => '4.2.01',
            'name' => 'Ingreso',
            'account_type' => 'Apropiacion',
        ]);

        $request = Request::create('/api/journal-entries', 'POST', [
            'entry_date' => '2026-12-10 12:30:00',
            'account_id' => $account->account_id,
            'details' => 'Ingreso operativo',
            'balance' => 40,
            'document_number' => '000124',
        ]);

        $response = app(JournalEntryController::class)->store($request);

        $this->assertSame(201, $response->getStatusCode());
        $this->assertDatabaseCount('balance_checksum', 0);
        $this->assertDatabaseHas('entry', [
            'account_id' => $account->account_id,
            'balance' => 40,
        ]);
    }
}
