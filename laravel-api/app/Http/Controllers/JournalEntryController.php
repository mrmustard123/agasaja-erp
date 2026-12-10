<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\BalanceChecksum;
use App\Models\Configuration;
use App\Models\Entry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Throwable;

class JournalEntryController extends Controller
{
    public function index(Request $request)
    {
        $startDate = $request->query('start_date');
        $endDate = $request->query('end_date');

        if (!$startDate || !$endDate) {
            $startDate = now()->subDays(30)->toDateString();
            $endDate = now()->toDateString();
        }

        if ($startDate > $endDate) {
            return response()->json([
                'message' => 'The end date must be equal to or later than the start date.',
            ], 422);
        }

        $rows = DB::table('entry as e')
            ->join('account as a', 'a.account_id', '=', 'e.account_id')
            ->select([
                'e.entry_id as entry_id',
                'e.entry_date as entry_date',
                'a.account_code as account_code',
                'a.name as account_name',
                'e.details as details',
                'e.balance as balance',
                'e.cbte_cont_nro as document_number',
            ])
            ->whereDate('e.entry_date', '>=', $startDate)
            ->whereDate('e.entry_date', '<=', $endDate)
            ->orderBy('e.entry_date')
            ->orderBy('e.entry_id')
            ->limit(3000)
            ->get();

        return response()->json($rows);
    }

    public function searchAccounts(Request $request)
    {
        $search = trim((string) $request->query('search', ''));

        if (strlen($search) < 2) {
            return response()->json([]);
        }

        $accounts = Account::query()
            ->select(['account_id', 'account_code', 'name'])
            ->where('account_type', 'Apropiacion')
            ->where(function ($query) use ($search) {
                $query->where('name', 'like', '%' . $search . '%')
                    ->orWhere('account_code', 'like', $search . '%');
            })
            ->orderBy('account_code')
            ->limit(20)
            ->get()
            ->map(fn ($account) => [
                'account_id' => $account->account_id,
                'account_code' => $account->account_code,
                'name' => $account->name,
            ]);

        return response()->json($accounts);
    }

    public function recent(Request $request)
    {
        $limit = max(1, min(20, (int) $request->query('limit', 20)));

        $rows = DB::table('entry as e')
            ->join('account as a', 'a.account_id', '=', 'e.account_id')
            ->select([
                'e.entry_id as entry_id',
                'e.entry_date as entry_date',
                'a.account_code as account_code',
                'a.name as account_name',
                'e.details as details',
                'e.balance as balance',
                'e.cbte_cont_tipo as document_type',
                'e.cbte_cont_nro as document_number',
            ])
            ->orderByDesc('e.entry_id')
            ->limit($limit)
            ->get();

        return response()->json($rows);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'entry_date' => ['required', 'date_format:Y-m-d H:i:s'],
            'account_id' => ['required', 'integer', 'exists:account,account_id'],
            'details' => ['nullable', 'string', 'max:500'],
            'balance' => ['required', 'numeric'],
            'document_type' => ['nullable', 'string', 'max:30'],
            'document_number' => ['nullable', 'string', 'max:30'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $account = Account::query()
            ->where('account_id', $request->integer('account_id'))
            ->where('account_type', 'Apropiacion')
            ->first();

        if (! $account) {
            return response()->json([
                'message' => 'The selected account is not an Apropiacion account.',
            ], 422);
        }

        try {
            $entry = DB::transaction(function () use ($request, $account) {
                $balance = round((float) $request->input('balance'), 5);

                $entry = Entry::create([
                    'entry_date' => $request->input('entry_date'),
                    'details' => $request->input('details'),
                    'balance' => $balance,
                    'account_id' => $account->account_id,
                    'cbte_cont_tipo' => $request->input('document_type'),
                    'cbte_cont_nro' => $request->input('document_number'),
                    'user_id' => $request->user()?->user_id,
                ]);

                $cashAccountPrefix = Configuration::query()
                    ->where('config_name', 'Codigo cuenta general')
                    ->value('config_value');

                $isCashAccount = is_string($cashAccountPrefix)
                    && $cashAccountPrefix !== ''
                    && str_starts_with((string) $account->account_code, $cashAccountPrefix);

                if ($isCashAccount) {
                    $lastChecksum = (float) (BalanceChecksum::query()
                        ->lockForUpdate()
                        ->orderByDesc('checksum_id')
                        ->value('checksum') ?? 0);

                    $budget = (float) (DB::table('entry')
                        ->whereIn('account_id', [432, 413, 419, 433, 434, 435, 579, 581, 582])
                        ->where('entry_date', '>=', '2019-06-28 11:48:46')
                        ->where('entry_date', '<', now()->addDay()->toDateTimeString())
                        ->sum('balance'));

                    BalanceChecksum::create([
                        'checksum_date' => $request->input('entry_date'),
                        'checksum' => round($lastChecksum + $balance, 5),
                        'budget' => round($budget, 5),
                        'cbte_cont_nro' => $request->input('document_number'),
                        'balance' => $balance,
                    ]);
                }

                return $entry;
            });
        } catch (Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => 'Could not save the journal entry.',
            ], 500);
        }

        return response()->json([
            'message' => 'Journal entry saved',
            'entry' => $entry,
        ], 201);
    }
}
