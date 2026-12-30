<?php
/**
 * @var bool $connected @var string $tab @var string $search @var int $page @var int $groupId
 * @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $groups
 * @var array<string, mixed>|null $editContact @var array<string, mixed>|null $editGroup
 */
$rows = isset($rows) ? $rows : [];
$totalPages = isset($totalPages) ? $totalPages : 1;
$self = $this->url('contacts', ['tab' => $tab, 'group' => $groupId ?: null]);
$c = $editContact ?: [];
$g = $editGroup ?: [];
?>
<section class="mh-card">
  <div class="mh-tabs" role="tablist">
    <a role="tab" href="<?= $this->e($this->url('contacts')) ?>" aria-selected="<?= $tab === 'contacts' ? 'true' : 'false' ?>">Contacts</a>
    <a role="tab" href="<?= $this->e($this->url('contacts', ['tab' => 'groups'])) ?>" aria-selected="<?= $tab === 'groups' ? 'true' : 'false' ?>">Groups</a>
  </div>

  <?= $this->partial('result', ['result' => $result, 'what' => $tab === 'groups' ? 'The groups' : 'The contacts']) ?>

  <?php if ($tab === 'contacts' && $connected): ?>
    <form class="mh-row mh-mb" method="get" action="<?= $this->e($this->url('contacts')) ?>" role="search">
      <label class="mh-sr-only" for="c-q">Search contacts</label>
      <input class="mh-input" id="c-q" name="q" type="search" placeholder="Search by name or email" value="<?= $this->e($search) ?>">
      <button type="submit" class="mh-btn mh-btn-secondary">Search</button>
      <?php if ($search !== ''): ?><a class="mh-btn mh-btn-ghost" href="<?= $this->e($this->url('contacts')) ?>">Clear</a><?php endif; ?>
    </form>

    <?php if ($result->ok() && $rows === []): ?>
      <div class="mh-empty"><h3><?= $search !== '' ? 'No matches' : 'No contacts yet' ?></h3><p>Add the people you invite to meetings.</p></div>
    <?php elseif ($rows !== []): ?>
      <form id="bulk" method="post" action="<?= $this->e($self) ?>"><?= $this->csrf() ?><input type="hidden" name="action" value="add_to_group"></form>
      <div class="mh-table-wrap"><table class="mh-table">
        <thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Phone</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
        <tbody>
        <?php foreach ($rows as $row): $id = $this->pick($row, ['id', 'contact_id'], ''); ?>
          <tr>
            <td><input type="checkbox" form="bulk" name="contact_ids[]" value="<?= $this->e($id) ?>" aria-label="Select <?= $this->e($this->personName($row)) ?>"></td>
            <td><?= $this->e($this->personName($row)) ?></td>
            <td><?= $this->e($this->pick($row, ['email'])) ?></td>
            <td><?= $this->e($this->pick($row, ['phone'])) ?></td>
            <td class="mh-actions">
              <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('contacts', ['edit' => $id, 'p' => $page > 1 ? $page : null])) ?>">Edit</a>
              <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Delete <?= $this->e($this->pick($row, ['email'], 'this contact')) ?> from your contacts?" style="display:inline">
                <?= $this->csrf() ?><input type="hidden" name="action" value="delete_contact"><input type="hidden" name="contact_id" value="<?= $this->e($id) ?>">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
      <div class="mh-row mh-mt">
        <label for="bulk-group">Add selected to group</label>
        <select class="mh-select" id="bulk-group" name="group_id" form="bulk" style="max-width:16rem">
          <?php foreach ($groups as $gr): ?><option value="<?= $this->e($this->pick($gr, ['id'], '')) ?>"><?= $this->e($this->pick($gr, ['name'])) ?></option><?php endforeach; ?>
        </select>
        <button type="submit" form="bulk" class="mh-btn mh-btn-sm mh-btn-secondary"<?= $groups === [] ? ' disabled' : '' ?>>Add to group</button>
      </div>
      <?= $this->partial('pagination', ['page_slug' => 'contacts', 'query' => [], 'page' => $page, 'totalPages' => $totalPages]) ?>
    <?php endif; ?>
  <?php endif; ?>

  <?php if ($tab === 'groups' && $connected): ?>
    <?php if ($groups === [] && $result->ok()): ?>
      <div class="mh-empty"><h3>No groups yet</h3><p>Groups let you invite several contacts at once.</p></div>
    <?php elseif ($groups !== []): ?>
      <div class="mh-table-wrap"><table class="mh-table">
        <thead><tr><th>Group</th><th>Description</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
        <tbody>
        <?php foreach ($groups as $gr): $gid = $this->pick($gr, ['id', 'group_id'], ''); ?>
          <tr>
            <td><strong><?= $this->e($this->pick($gr, ['name'])) ?></strong></td>
            <td class="mh-muted"><?= $this->e($this->pick($gr, ['description'], '')) ?></td>
            <td class="mh-actions">
              <a class="mh-btn mh-btn-sm" href="<?= $this->e($this->url('contacts', ['tab' => 'groups', 'group' => $gid])) ?>">Members</a>
              <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('contacts', ['tab' => 'groups', 'edit_group' => $gid])) ?>">Edit</a>
              <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Delete the group? Its contacts stay in your contact list." style="display:inline">
                <?= $this->csrf() ?><input type="hidden" name="action" value="delete_group"><input type="hidden" name="group_id" value="<?= $this->e($gid) ?>">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
    <?php endif; ?>

    <form class="mh-form mh-mt" method="post" action="<?= $this->e($self) ?>">
      <?= $this->csrf() ?><input type="hidden" name="action" value="save_group"><input type="hidden" name="group_id" value="<?= $this->e($this->pick($g, ['id'], '')) ?>">
      <div class="mh-form-row">
        <div class="mh-field"><label for="g-name"><?= $g ? 'Group name' : 'New group' ?></label><input class="mh-input" id="g-name" name="name" required value="<?= $this->e($this->pick($g, ['name'], '')) ?>" placeholder="Sales team"></div>
        <div class="mh-field"><label for="g-desc">Description</label><input class="mh-input" id="g-desc" name="description" value="<?= $this->e($this->pick($g, ['description'], '')) ?>" placeholder="Optional"></div>
      </div>
      <div class="mh-form-actions">
        <?php if ($g): ?><a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('contacts', ['tab' => 'groups'])) ?>">Cancel</a><?php endif; ?>
        <button type="submit" class="mh-btn"><?= $g ? 'Save group' : 'Add group' ?></button>
      </div>
    </form>

    <?php if ($groupId > 0): ?>
      <section class="mh-card mh-mt">
        <div class="mh-card-header"><h2>Members</h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($this->url('contacts', ['tab' => 'groups'])) ?>">Close</a></div>
        <?= $this->partial('result', ['result' => isset($membersResult) ? $membersResult : null, 'what' => 'The group']) ?>
        <?php $members = isset($members) ? $members : []; ?>
        <?php if ($members === []): ?>
          <p class="mh-muted">No one is in this group yet.</p>
        <?php else: ?>
          <form method="post" action="<?= $this->e($self) ?>">
            <?= $this->csrf() ?><input type="hidden" name="action" value="remove_from_group">
            <div class="mh-table-wrap"><table class="mh-table">
              <thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th></tr></thead>
              <tbody>
              <?php foreach ($members as $m): ?>
                <tr><td><input type="checkbox" name="contact_ids[]" value="<?= $this->e($this->pick($m, ['contact_id', 'id'], '')) ?>" aria-label="Select <?= $this->e($this->personName($m)) ?>"></td><td><?= $this->e($this->personName($m)) ?></td><td><?= $this->e($this->pick($m, ['email'])) ?></td></tr>
              <?php endforeach; ?>
              </tbody>
            </table></div>
            <div class="mh-form-actions mh-mt"><button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary">Remove selected</button></div>
          </form>
        <?php endif; ?>
        <form class="mh-form mh-mt" method="post" action="<?= $this->e($self) ?>" enctype="multipart/form-data">
          <?= $this->csrf() ?><input type="hidden" name="action" value="import">
          <div class="mh-field"><label for="g-csv">Import contacts from CSV</label><input class="mh-input" id="g-csv" name="csv" type="file" accept=".csv,text/csv" required><span class="mh-hint">Header row with <code>email</code>, <code>first_name</code>, <code>last_name</code> (or <code>name</code>). Up to 5000 rows.</span></div>
          <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Import into this group</button></div>
        </form>
      </section>
    <?php endif; ?>
  <?php endif; ?>
</section>

<dialog class="mh-modal" id="contact-dialog" aria-labelledby="contact-dialog-title">
  <form class="mh-form" method="post" action="<?= $this->e($self) ?>">
    <div class="mh-modal-body">
      <h2 id="contact-dialog-title"><?= $c ? 'Edit contact' : 'Add contact' ?></h2>
      <?= $this->csrf() ?><input type="hidden" name="action" value="save_contact"><input type="hidden" name="contact_id" value="<?= $this->e($this->pick($c, ['id'], '')) ?>">
      <div class="mh-form-row">
        <div class="mh-field"><label for="c-first">First name</label><input class="mh-input" id="c-first" name="firstname" required value="<?= $this->e($this->pick($c, ['first_name', 'firstname'], '')) ?>"></div>
        <div class="mh-field"><label for="c-last">Last name</label><input class="mh-input" id="c-last" name="lastname" value="<?= $this->e($this->pick($c, ['last_name', 'lastname'], '')) ?>"></div>
      </div>
      <div class="mh-field"><label for="c-email">Email</label><input class="mh-input" id="c-email" name="email" type="email" required value="<?= $this->e($this->pick($c, ['email'], '')) ?>"></div>
      <div class="mh-form-row">
        <div class="mh-field"><label for="c-cc">Country code</label><input class="mh-input" id="c-cc" name="country_code" placeholder="+1" value="<?= $this->e($this->pick($c, ['country_code'], '')) ?>"></div>
        <div class="mh-field"><label for="c-phone">Phone</label><input class="mh-input" id="c-phone" name="phone" value="<?= $this->e($this->pick($c, ['phone'], '')) ?>"></div>
      </div>
    </div>
    <div class="mh-modal-footer">
      <button type="button" class="mh-btn mh-btn-secondary" onclick="this.closest('dialog').close()">Cancel</button>
      <button type="submit" class="mh-btn"><?= $c ? 'Save contact' : 'Add contact' ?></button>
    </div>
  </form>
</dialog>
<?php if ($c): ?>
  <script>document.getElementById('contact-dialog').showModal();</script>
<?php endif; ?>
