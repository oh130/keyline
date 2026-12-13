package com.keyline.common.numbering;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 문서 번호(주문·작업 지시·로트·시리얼)의 마지막 발급 값. 키 예: "WO-261218", "SN-KL65-261218" */
@Entity
@Table(name = "doc_sequence")
public class DocSequence {

	@Id
	@Column(length = 60)
	private String seqKey;

	@Column(nullable = false)
	private long lastValue;

	protected DocSequence() {
	}

	public DocSequence(String seqKey) {
		this.seqKey = seqKey;
	}

	public long increment() {
		return ++lastValue;
	}
}
